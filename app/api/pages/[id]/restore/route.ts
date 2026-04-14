import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma/client";
import { requireAuth, requireServerMode, ok, fail } from "@/lib/api-helpers";
import { writeAuditLog } from "../../route";
import type { Page, Section } from "@/types";

type Params = { params: { id: string } };

export async function POST(request: NextRequest, { params }: Params): Promise<NextResponse> {
  const modeErr = requireServerMode();
  if (modeErr) return modeErr;

  const { admin, error } = await requireAuth(request);
  if (error) return error;

  const page = await prisma.page.findUnique({ where: { id: params.id } });

  if (!page) return fail("Page not found.", "NOT_FOUND", 404);
  if (!page.deletedAt) return fail("Page is not deleted.", "VALIDATION_ERROR", 422);

  const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;
  if (Date.now() - page.deletedAt.getTime() > thirtyDaysMs) {
    return fail(
      "Page cannot be restored — it was deleted more than 30 days ago.",
      "RESTORE_EXPIRED",
      422
    );
  }

  const restored = await prisma.page.update({
    where: { id: params.id },
    data: { deletedAt: null },
  });

  await writeAuditLog(admin!.sub, "restore", "pages", params.id, page, restored);

  return ok<Page>({
    id: restored.id,
    slug: restored.slug,
    title: restored.title,
    metaDescription: restored.metaDescription,
    sections: (restored.sectionsJson as Section[]) ?? [],
    isPublished: restored.isPublished,
    createdAt: restored.createdAt.toISOString(),
    updatedAt: restored.updatedAt.toISOString(),
    deletedAt: null,
  });
}
