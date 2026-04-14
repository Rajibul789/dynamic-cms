import { NextRequest, NextResponse } from "next/server";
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
  // FIX (Issue #1): requireServerMode() must be the very first call.
  // It returns early BEFORE any Prisma import, so DATABASE_URL is never
  // accessed in Firebase mode — preventing the "Invalid value for datasource url" crash.
  const modeErr = requireServerMode();
  if (modeErr) return modeErr;

  const { error } = await requireAuth(request);
  if (error) return error;

  // FIX (Issue #1): Dynamic import — Prisma is only instantiated when this
  // code path is reached (server mode confirmed above).
  const { prisma } = await import("@/lib/prisma/client");

  const pages = await prisma.page.findMany({
    where: { deletedAt: null },
    orderBy: { updatedAt: "desc" },
  });

  const mapped: Page[] = pages.map(mapPage);
  return ok(mapped);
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

  // Slug uniqueness (only among non-deleted pages)
  const existing = await prisma.page.findFirst({
    where: { slug, deletedAt: null },
  });
  if (existing) {
    return fail(`Slug "${slug}" is already in use.`, "DUPLICATE", 409);
  }

  const sections = sanitizeSections(rawSections as Section[]);

  try {
    const page = await prisma.page.create({
      data: {
        id: uuidv4(),
        title,
        slug,
        metaDescription,
        sectionsJson: sections,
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
