import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma/client";
import { requireAuth, requireServerMode, ok, fail } from "@/lib/api-helpers";
import { SettingsSchema } from "@/lib/validators/schemas";
import { writeAuditLog } from "@/app/api/pages/route";
import type { SiteSettings } from "@/types";

const DEFAULT_SETTINGS = {
  siteName: "My Website",
  logoUrl: "",
  primaryColor: "#3B82F6",
  socialLinksJson: { facebook: "", twitter: "", instagram: "" },
  contactEmail: "",
  footerText: "",
};

function mapSettings(s: {
  siteName: string; logoUrl: string; primaryColor: string;
  socialLinksJson: unknown; contactEmail: string; footerText: string;
  updatedAt: Date;
}): SiteSettings {
  const social = (s.socialLinksJson as { facebook?: string; twitter?: string; instagram?: string }) ?? {};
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

  let settings = await prisma.settings.findUnique({ where: { id: 1 } });

  if (!settings) {
    settings = await prisma.settings.create({ data: DEFAULT_SETTINGS });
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
    return fail(parsed.error.errors[0]?.message ?? "Validation failed.", "VALIDATION_ERROR", 422);
  }

  const before = await prisma.settings.findUnique({ where: { id: 1 } });

  const updated = await prisma.settings.upsert({
    where: { id: 1 },
    create: {
      ...DEFAULT_SETTINGS,
      ...parsed.data,
      socialLinksJson: parsed.data.socialLinks,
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

  await writeAuditLog(admin!.sub, "update", "settings", "1", before, updated);

  return ok(mapSettings(updated));
}
