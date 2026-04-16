import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import {
  requireAuth,
  requireServerMode,
  ok,
  fail,
  parsePrismaError,
  sanitizeSections,
  writeAuditLog,
} from "@/lib/api-helpers";
import { PageCreateSchema } from "@/lib/validators/schemas";
import { v4 as uuidv4 } from "uuid";
import type { Page, Section } from "@/types";

export async function GET(request: NextRequest): Promise<NextResponse> {
  const modeErr = requireServerMode();
  if (modeErr) return modeErr;

  const { error } = await requireAuth(request);
  if (error) return error;

  const { prisma } = await import("@/lib/prisma/client");

  const pages = await prisma.page.findMany({
    where: { deletedAt: null },
    orderBy: { updatedAt: "desc" },
  });

  return ok(pages.map(mapPage));
}

export async function POST(request: NextRequest): Promise<NextResponse> {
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

  const parsed = PageCreateSchema.safeParse(body);
  if (!parsed.success) {
    return fail(
      parsed.error.errors[0]?.message ?? "Validation failed.",
      "VALIDATION_ERROR",
      422
    );
  }

  const { title, slug, metaDescription, sections: rawSections, isPublished } =
    parsed.data;

  const { prisma } = await import("@/lib/prisma/client");

  // Slug uniqueness (among non-deleted pages only)
  const existing = await prisma.page.findFirst({
    where: { slug, deletedAt: null },
  });
  if (existing) {
    return fail(`Slug "${slug}" is already in use.`, "DUPLICATE", 409);
  }

  // FIX (Issue #2): sanitizeSections now returns SanitizeResult.
  // If dangerous content was detected, write an xss_attempt audit log entry
  // BEFORE discarding the original HTML — this is the only moment we have it.
  const sanitizeResult = sanitizeSections(rawSections as Section[]);

  try {
    const page = await prisma.page.create({
      data: {
        id: uuidv4(),
        title,
        slug,
        metaDescription,
        sectionsJson: sanitizeResult.sections,
        isPublished,
      },
    });

    await writeAuditLog({
      adminId: admin!.sub,
      action: "create",
      collection: "pages",
      documentId: page.id,
      before: null,
      after: page,
    });

    // Log XSS attempt separately — after the page is created so we have the ID
    if (sanitizeResult.xssDetected) {
      await writeAuditLog({
        adminId: admin!.sub,
        action: "xss_attempt",
        collection: "pages",
        documentId: page.id,
        before: null,
        after: {
          message:
            "Script tags or inline event handlers were stripped from a custom HTML section during page creation.",
          details: sanitizeResult.xssDetails,
        },
      });
    }

    if (isPublished) {
      revalidatePath(`/${slug}`);
    }

    return ok(mapPage(page), 201);
  } catch (err) {
    const { message, code, status } = parsePrismaError(err);
    return fail(message, code, status);
  }
}

// ── Shared page mapper ─────────────────────────────────────────────────────────

export function mapPage(p: {
  id: string;
  slug: string;
  title: string;
  metaDescription: string;
  sectionsJson: unknown;
  isPublished: boolean;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
}): Page {
  return {
    id: p.id,
    slug: p.slug,
    title: p.title,
    metaDescription: p.metaDescription,
    sections: (p.sectionsJson as Section[]) ?? [],
    isPublished: p.isPublished,
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
    deletedAt: p.deletedAt?.toISOString() ?? null,
  };
}
