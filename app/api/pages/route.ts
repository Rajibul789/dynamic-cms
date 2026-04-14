import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma/client";
import { requireAuth, requireServerMode, ok, fail, parsePrismaError } from "@/lib/api-helpers";
import { PageCreateSchema } from "@/lib/validators/schemas";
import { v4 as uuidv4 } from "uuid";
import DOMPurify from "isomorphic-dompurify";
import type { Page, Section } from "@/types";

export async function GET(request: NextRequest): Promise<NextResponse> {
  const modeErr = requireServerMode();
  if (modeErr) return modeErr;

  const { error } = await requireAuth(request);
  if (error) return error;

  const pages = await prisma.page.findMany({
    where: { deletedAt: null },
    orderBy: { updatedAt: "desc" },
  });

  const mapped: Page[] = pages.map((p) => ({
    id: p.id,
    slug: p.slug,
    title: p.title,
    metaDescription: p.metaDescription,
    sections: p.sectionsJson as Section[],
    isPublished: p.isPublished,
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
    deletedAt: p.deletedAt?.toISOString() ?? null,
  }));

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
    return fail(parsed.error.errors[0]?.message ?? "Validation failed.", "VALIDATION_ERROR", 422);
  }

  const { title, slug, metaDescription, sections: rawSections, isPublished } = parsed.data;

  // Slug uniqueness (only among non-deleted pages)
  const existing = await prisma.page.findFirst({ where: { slug, deletedAt: null } });
  if (existing) {
    return fail(`Slug "${slug}" is already in use.`, "DUPLICATE", 409);
  }

  // Sanitize custom HTML sections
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

    await writeAuditLog(admin!.sub, "create", "pages", page.id, null, page);

    const mapped: Page = {
      id: page.id,
      slug: page.slug,
      title: page.title,
      metaDescription: page.metaDescription,
      sections: page.sectionsJson as Section[],
      isPublished: page.isPublished,
      createdAt: page.createdAt.toISOString(),
      updatedAt: page.updatedAt.toISOString(),
      deletedAt: null,
    };

    return ok(mapped, 201);
  } catch (err) {
    const { message, code, status } = parsePrismaError(err);
    return fail(message, code, status);
  }
}

// ── Shared helpers ────────────────────────────────────────────────────────────

function sanitizeSections(sections: Section[]): Section[] {
  return sections.map((s) => {
    if (s.type !== "custom") return s;
    return {
      ...s,
      html: DOMPurify.sanitize(s.html, {
        ALLOWED_TAGS: ["p","br","strong","em","u","h1","h2","h3","h4","h5","h6",
          "ul","ol","li","a","img","table","thead","tbody","tr","th","td",
          "blockquote","code","pre","hr","div","span"],
        ALLOWED_ATTR: ["href","src","alt","class","id","style","target","rel"],
      }),
    };
  });
}

async function writeAuditLog(
  adminId: string, action: string, collection: string,
  documentId: string, before: unknown, after: unknown
) {
  await prisma.auditLog.create({
    data: {
      id: uuidv4(),
      adminId,
      action: action as import("@prisma/client").AuditAction,
      collection,
      documentId,
      beforeJson: before ? (before as object) : undefined,
      afterJson: after ? (after as object) : undefined,
    },
  }).catch(() => {}); // Non-fatal
}

export { sanitizeSections, writeAuditLog };
