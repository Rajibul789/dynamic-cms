import { NextRequest, NextResponse } from "next/server";
import { requireAuth, requireServerMode, ok, fail, writeAuditLog } from "@/lib/api-helpers";
import { mapPage } from "@/app/api/pages/route";

type Params = { params: { id: string } };

export async function POST(
  request: NextRequest,
  { params }: Params
): Promise<NextResponse> {
  const modeErr = requireServerMode();
  if (modeErr) return modeErr;

  const { admin, error } = await requireAuth(request);
  if (error) return error;

  const { prisma } = await import("@/lib/prisma/client");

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

  await writeAuditLog({
    adminId: admin!.sub,
    action: "restore",
    collection: "pages",
    documentId: params.id,
    before: page,
    after: restored,
  });

  return ok(mapPage(restored));
}
