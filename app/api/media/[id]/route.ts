import { NextRequest, NextResponse } from "next/server";
import { unlink } from "fs/promises";
import { join } from "path";
import { prisma } from "@/lib/prisma/client";
import { requireAuth, requireServerMode, ok, fail } from "@/lib/api-helpers";
import { writeAuditLog } from "@/app/api/pages/route";

type Params = { params: { id: string } };

export async function DELETE(request: NextRequest, { params }: Params): Promise<NextResponse> {
  const modeErr = requireServerMode();
  if (modeErr) return modeErr;

  const { admin, error } = await requireAuth(request);
  if (error) return error;

  const media = await prisma.media.findFirst({ where: { id: params.id, deletedAt: null } });
  if (!media) return fail("Media item not found.", "NOT_FOUND", 404);

  // Soft-delete the DB record first
  await prisma.media.update({
    where: { id: params.id },
    data: { deletedAt: new Date() },
  });

  await writeAuditLog(admin!.sub, "delete", "media", params.id, media, null);

  // Best-effort file deletion — don't fail if already gone
  try {
    const absPath = join(process.cwd(), "public", media.storagePath);
    await unlink(absPath);
  } catch {
    // Non-fatal
  }

  return ok(null);
}
