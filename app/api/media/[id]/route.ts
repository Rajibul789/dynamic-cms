import { NextRequest, NextResponse } from "next/server";
import { unlink } from "fs/promises";
import { join } from "path";
import { requireAuth, requireServerMode, ok, fail, writeAuditLog } from "@/lib/api-helpers";

type Params = { params: { id: string } };

export async function DELETE(
  request: NextRequest,
  { params }: Params
): Promise<NextResponse> {
  const modeErr = requireServerMode();
  if (modeErr) return modeErr;

  const { admin, error } = await requireAuth(request);
  if (error) return error;

  const { prisma } = await import("@/lib/prisma/client");

  const media = await prisma.media.findFirst({
    where: { id: params.id, deletedAt: null },
  });
  if (!media) return fail("Media item not found.", "NOT_FOUND", 404);

  // Soft-delete the DB record first — if storage deletion fails, the record is
  // still marked deleted and won't appear in the media library.
  await prisma.media.update({
    where: { id: params.id },
    data: { deletedAt: new Date() },
  });

  await writeAuditLog({
    adminId: admin!.sub,
    action: "delete",
    collection: "media",
    documentId: params.id,
    before: media,
    after: null,
  });

  // Best-effort file deletion — don't fail the request if the file is already gone.
  try {
    const absPath = join(process.cwd(), "public", media.storagePath);
    await unlink(absPath);
  } catch {
    // Non-fatal
  }

  return ok(null);
}
