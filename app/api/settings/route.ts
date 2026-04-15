import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { requireAuth, requireServerMode, ok, fail, writeAuditLog } from "@/lib/api-helpers";
import { SettingsSchema } from "@/lib/validators/schemas";
import type { SiteSettings } from "@/types";

const DEFAULT_SETTINGS_DATA = {
  siteName: "My Website",
  logoUrl: "",
  primaryColor: "#3B82F6",
  socialLinksJson: { facebook: "", twitter: "", instagram: "" },
  contactEmail: "",
  footerText: "",
};

function mapSettings(s: {
  siteName: string;
  logoUrl: string;
  primaryColor: string;
  socialLinksJson: unknown;
  contactEmail: string;
  footerText: string;
  updatedAt: Date;
}): SiteSettings {
  const social =
    (s.socialLinksJson as {
      facebook?: string;
      twitter?: string;
      instagram?: string;
    }) ?? {};
  return {
    siteName: s.siteName,
    logoUrl: s.logoUrl,
    primaryColor: s.primaryColor,
    socialLinks: {
      facebook: social.facebook ?? "",
      twitter: social.twitter ?? "",
      instagram: social.instagram ?? "",
    },
    contactEmail: s.contactEmail,
    footerText: s.footerText,
    updatedAt: s.updatedAt.toISOString(),
  };
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const modeErr = requireServerMode();
  if (modeErr) return modeErr;

  const { error } = await requireAuth(request);
  if (error) return error;

  const { prisma } = await import("@/lib/prisma/client");

  let settings = await prisma.settings.findUnique({ where: { id: 1 } });
  if (!settings) {
    settings = await prisma.settings.create({ data: DEFAULT_SETTINGS_DATA });
  }

  return ok(mapSettings(settings));
}

export async function PATCH(request: NextRequest): Promise<NextResponse> {
  const modeErr = requireServerMode();
  if (modeErr) return modeErr;

  const { admin, error } = await requireAuth(request);
  if (error) return error;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return fail("Request body must be valid JSON.", "BAD_REQUEST", 400);
  }

  const parsed = SettingsSchema.safeParse(body);
  if (!parsed.success) {
    return fail(
      parsed.error.errors[0]?.message ?? "Validation failed.",
      "VALIDATION_ERROR",
      422
    );
  }

  const { prisma } = await import("@/lib/prisma/client");

  const before = await prisma.settings.findUnique({ where: { id: 1 } });

  const updated = await prisma.settings.upsert({
    where: { id: 1 },
    create: {
      ...DEFAULT_SETTINGS_DATA,
      siteName: parsed.data.siteName,
      logoUrl: parsed.data.logoUrl,
      primaryColor: parsed.data.primaryColor,
      socialLinksJson: parsed.data.socialLinks,
      contactEmail: parsed.data.contactEmail,
      footerText: parsed.data.footerText,
    },
    update: {
      siteName: parsed.data.siteName,
      logoUrl: parsed.data.logoUrl,
      primaryColor: parsed.data.primaryColor,
      socialLinksJson: parsed.data.socialLinks,
      contactEmail: parsed.data.contactEmail,
      footerText: parsed.data.footerText,
    },
  });

  await writeAuditLog({
    adminId: admin!.sub,
    action: "update",
    collection: "settings",
    documentId: "1",
    before,
    after: updated,
  });

  // Revalidate the public layout so the updated site name, logo, colors,
  // and footer text appear immediately without waiting for ISR timeout.
  // "layout" type invalidates the cached layout segment for all child paths.
  revalidatePath("/", "layout");

  return ok(mapSettings(updated));
}
