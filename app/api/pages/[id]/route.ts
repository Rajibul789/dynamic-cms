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
import { mapPage } from "@/app/api/pages/route";
import { PageUpdateSchema } from "@/lib/validators/schemas";
import type { Section } from "@/types";

type Params = { params: { id: string } };

export async function GET(
  request: NextRequest,
  { params }: Params
): Promise<NextResponse> {
  const modeErr = requireServerMode();
  if (modeErr) return modeErr;

  const { error } = await requireAuth(request);
  if (error) return error;

  const { prisma } = await import("@/lib/prisma/client");

  const page = await prisma.page.findFirst({
    where: { id: params.id, deletedAt: null },
  });

  if (!page) return fail("Page not found.", "NOT_FOUND", 404);
  return ok(mapPage(page));
}

export async function PATCH(
  request: NextRequest,
  { params }: Params
): Promise<NextResponse> {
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
    return fail(
      parsed.error.errors[0]?.message ?? "Validation failed.",
      "VALIDATION_ERROR",
      422
    );
  }

  const { prisma } = await import("@/lib/prisma/client");

  const current = await prisma.page.findFirst({
    where: { id: params.id, deletedAt: null },
  });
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

  const { sections: rawSections, ...restFields } = parsed.data;

  // Slug uniqueness (only when slug is actually changing)
  if (restFields.slug && restFields.slug !== current.slug) {
    const slugConflict = await prisma.page.findFirst({
      where: { slug: restFields.slug, deletedAt: null, NOT: { id: params.id } },
    });
    if (slugConflict) {
      return fail(
        `Slug "${restFields.slug}" is already in use.`,
        "DUPLICATE",
        409
      );
    }
  }

  // FIX (Issue #2): Capture SanitizeResult so we can log XSS attempts.
  const sanitizeResult =
    rawSections !== undefined
      ? sanitizeSections(rawSections as Section[])
      : null;

  const sections = sanitizeResult?.sections;

  try {
    const updated = await prisma.page.update({
      where: { id: params.id },
      data: {
        ...(restFields.title !== undefined && { title: restFields.title }),
        ...(restFields.slug !== undefined && { slug: restFields.slug }),
        ...(restFields.metaDescription !== undefined && {
          metaDescription: restFields.metaDescription,
        }),
        ...(restFields.isPublished !== undefined && {
          isPublished: restFields.isPublished,
        }),
        ...(sections !== undefined && { sectionsJson: sections }),
      },
    });

    const auditAction =
      updated.isPublished !== current.isPublished
        ? updated.isPublished
          ? "publish"
          : "unpublish"
        : "update";

    await writeAuditLog({
      adminId: admin!.sub,
      action: auditAction,
      collection: "pages",
      documentId: params.id,
      before: current,
      after: updated,
    });

    // FIX (Issue #2): Write xss_attempt audit log when dangerous content was stripped.
    if (sanitizeResult?.xssDetected) {
      await writeAuditLog({
        adminId: admin!.sub,
        action: "xss_attempt",
        collection: "pages",
        documentId: params.id,
        before: null,
        after: {
          message:
            "Script tags or inline event handlers were stripped from a custom HTML section during page update.",
          details: sanitizeResult.xssDetails,
        },
      });
    }

    // On-demand ISR revalidation
    revalidatePath(`/${updated.slug}`);
    if (restFields.slug && restFields.slug !== current.slug) {
      revalidatePath(`/${current.slug}`);
    }

    return ok(mapPage(updated));
  } catch (err) {
    const { message, code, status } = parsePrismaError(err);
    return fail(message, code, status);
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: Params
): Promise<NextResponse> {
  const modeErr = requireServerMode();
  if (modeErr) return modeErr;

  const { admin, error } = await requireAuth(request);
  if (error) return error;

  const { prisma } = await import("@/lib/prisma/client");

  const page = await prisma.page.findFirst({
    where: { id: params.id, deletedAt: null },
  });
  if (!page) return fail("Page not found.", "NOT_FOUND", 404);

  await prisma.page.update({
    where: { id: params.id },
    data: { deletedAt: new Date() },
  });

  await writeAuditLog({
    adminId: admin!.sub,
    action: "delete",
    collection: "pages",
    documentId: params.id,
    before: page,
    after: null,
  });

  revalidatePath(`/${page.slug}`);
  return ok(null);
}
