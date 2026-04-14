import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma/client";
import { requireAuth, requireServerMode, ok, fail, parsePrismaError } from "@/lib/api-helpers";
import { PageUpdateSchema } from "@/lib/validators/schemas";
import type { Page, Section } from "@/types";
import { sanitizeSections, writeAuditLog } from "../route";

type Params = { params: { id: string } };

export async function GET(request: NextRequest, { params }: Params): Promise<NextResponse> {
  const modeErr = requireServerMode();
  if (modeErr) return modeErr;

  const { error } = await requireAuth(request);
  if (error) return error;

  const page = await prisma.page.findFirst({
    where: { id: params.id, deletedAt: null },
  });

  if (!page) return fail("Page not found.", "NOT_FOUND", 404);

  return ok(mapPage(page));
}

export async function PATCH(request: NextRequest, { params }: Params): Promise<NextResponse> {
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

  const parsed = PageUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return fail(parsed.error.errors[0]?.message ?? "Validation failed.", "VALIDATION_ERROR", 422);
  }

  const current = await prisma.page.findFirst({ where: { id: params.id, deletedAt: null } });
  if (!current) return fail("Page not found.", "NOT_FOUND", 404);

  // Optimistic concurrency check
  const clientUpdatedAt = (body as Record<string, unknown>)["clientUpdatedAt"];
  if (clientUpdatedAt && typeof clientUpdatedAt === "string") {
    const serverUpdatedAt = current.updatedAt.toISOString();
    if (serverUpdatedAt !== clientUpdatedAt) {
      return NextResponse.json(
        {
          ok: false,
          error: "Page was modified by another user.",
          code: "EDIT_CONFLICT",
          serverUpdatedAt,
          modifiedBy: "another admin",
        },
        { status: 409 }
      );
    }
  }

  // Slug uniqueness if slug is changing
  const { clientUpdatedAt: _ignored, sections: rawSections, ...updateFields } = parsed.data as Record<string, unknown>;

  if (updateFields["slug"] && updateFields["slug"] !== current.slug) {
    const slugConflict = await prisma.page.findFirst({
      where: { slug: updateFields["slug"] as string, deletedAt: null, NOT: { id: params.id } },
    });
    if (slugConflict) {
      return fail(`Slug "${updateFields["slug"]}" is already in use.`, "DUPLICATE", 409);
    }
  }

  const sections = rawSections
    ? sanitizeSections(rawSections as Section[])
    : undefined;

  try {
    const updated = await prisma.page.update({
      where: { id: params.id },
      data: {
        ...(updateFields["title"] !== undefined && { title: updateFields["title"] as string }),
        ...(updateFields["slug"] !== undefined && { slug: updateFields["slug"] as string }),
        ...(updateFields["metaDescription"] !== undefined && { metaDescription: updateFields["metaDescription"] as string }),
        ...(updateFields["isPublished"] !== undefined && { isPublished: updateFields["isPublished"] as boolean }),
        ...(sections !== undefined && { sectionsJson: sections }),
      },
    });

    await writeAuditLog(
      admin!.sub,
      updated.isPublished !== current.isPublished
        ? (updated.isPublished ? "publish" : "unpublish")
        : "update",
      "pages",
      params.id,
      current,
      updated
    );

    return ok(mapPage(updated));
  } catch (err) {
    const { message, code, status } = parsePrismaError(err);
    return fail(message, code, status);
  }
}

export async function DELETE(request: NextRequest, { params }: Params): Promise<NextResponse> {
  const modeErr = requireServerMode();
  if (modeErr) return modeErr;

  const { admin, error } = await requireAuth(request);
  if (error) return error;

  const page = await prisma.page.findFirst({ where: { id: params.id, deletedAt: null } });
  if (!page) return fail("Page not found.", "NOT_FOUND", 404);

  await prisma.page.update({
    where: { id: params.id },
    data: { deletedAt: new Date() },
  });

  await writeAuditLog(admin!.sub, "delete", "pages", params.id, page, null);
  return ok(null);
}

// ── /api/pages/[id]/restore ────────────────────────────────────────────────────
// Next.js doesn't support nested dynamic routes inline — this POST method handles
// restore. The server adapter calls /api/pages/{id}/restore via POST.
// We detect it by reading a header or body flag (cleaner: use a separate route file).
// For simplicity, the restore logic is here and matched by the adapter URL pattern.

function mapPage(p: {
  id: string; slug: string; title: string; metaDescription: string;
  sectionsJson: unknown; isPublished: boolean;
  createdAt: Date; updatedAt: Date; deletedAt: Date | null;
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
