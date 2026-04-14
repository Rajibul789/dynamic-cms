import { NextRequest, NextResponse } from "next/server";
import { writeFile, mkdir } from "fs/promises";
import { join } from "path";
import { requireAuth, requireServerMode, ok, fail, writeAuditLog } from "@/lib/api-helpers";
import { validateMimeType } from "@/lib/mime-validator";
import { optimizeFile } from "@/lib/image-optimizer";
import { v4 as uuidv4 } from "uuid";
import type { MediaItem } from "@/types";

export async function GET(request: NextRequest): Promise<NextResponse> {
  const modeErr = requireServerMode();
  if (modeErr) return modeErr;

  const { error } = await requireAuth(request);
  if (error) return error;

  const { prisma } = await import("@/lib/prisma/client");

  const media = await prisma.media.findMany({
    where: { deletedAt: null },
    orderBy: { createdAt: "desc" },
  });

  const mapped: MediaItem[] = media.map((m) => ({
    id: m.id,
    filename: m.filename,
    url: m.url,
    storagePath: m.storagePath,
    mimeType: m.mimeType,
    sizeBytes: m.sizeBytes,
    uploadedBy: m.uploadedBy,
    createdAt: m.createdAt.toISOString(),
    deletedAt: m.deletedAt?.toISOString() ?? null,
  }));

  return ok(mapped);
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const modeErr = requireServerMode();
  if (modeErr) return modeErr;

  const { admin, error } = await requireAuth(request);
  if (error) return error;

  // Parse multipart form data
  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return fail("Could not parse form data.", "BAD_REQUEST", 400);
  }

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return fail("A file field is required.", "VALIDATION_ERROR", 422);
  }

  // Size limit check
  const MAX_BYTES = parseInt(
    process.env.MAX_FILE_SIZE_BYTES ?? "5242880",
    10
  );
  if (file.size > MAX_BYTES) {
    return fail(
      `File exceeds the ${Math.round(MAX_BYTES / 1024 / 1024)} MB limit.`,
      "FILE_TOO_LARGE",
      413
    );
  }

  // Read raw bytes
  const rawBuffer = Buffer.from(await file.arrayBuffer());

  // Server-side MIME detection — ignores the client-supplied Content-Type
  let detectedMime: string;
  try {
    detectedMime = validateMimeType(rawBuffer);
  } catch (mimeErr) {
    return fail((mimeErr as Error).message, "INVALID_MIME", 422);
  }

  // Optimise raster images; SVG and PDF pass through unchanged
  let optimized: Awaited<ReturnType<typeof optimizeFile>>;
  try {
    optimized = await optimizeFile(rawBuffer, detectedMime);
  } catch {
    return fail("Image processing failed.", "OPTIMIZATION_ERROR", 500);
  }

  // Build storage path
  const year = new Date().getFullYear();
  const month = String(new Date().getMonth() + 1).padStart(2, "0");
  const id = uuidv4();
  const filename = `${id}.${optimized.extension}`;
  const relPath = `/uploads/${year}/${month}/${filename}`;
  const absDir = join(process.cwd(), "public", "uploads", String(year), month);
  const absPath = join(absDir, filename);

  try {
    await mkdir(absDir, { recursive: true });
    await writeFile(absPath, optimized.buffer);
  } catch {
    return fail("Failed to write file to disk.", "FS_ERROR", 500);
  }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  const url = `${appUrl}${relPath}`;

  const { prisma } = await import("@/lib/prisma/client");

  // Create DB record — clean up the written file if this fails to prevent orphans
  let media: Awaited<ReturnType<typeof prisma.media.create>>;
  try {
    media = await prisma.media.create({
      data: {
        id,
        filename: file.name,
        url,
        storagePath: relPath,
        mimeType: optimized.mimeType as string,
        sizeBytes: optimized.sizeBytes,
        uploadedBy: admin!.sub,
      },
    });
  } catch {
    const { unlink } = await import("fs/promises");
    await unlink(absPath).catch(() => {});
    return fail("Failed to save media record.", "DB_ERROR", 500);
  }

  await writeAuditLog({
    adminId: admin!.sub,
    action: "create",
    collection: "media",
    documentId: media.id,
    before: null,
    after: media,
  });

  const result: MediaItem = {
    id: media.id,
    filename: media.filename,
    url: media.url,
    storagePath: media.storagePath,
    mimeType: media.mimeType,
    sizeBytes: media.sizeBytes,
    uploadedBy: media.uploadedBy,
    createdAt: media.createdAt.toISOString(),
    deletedAt: null,
  };

  return ok(result, 201);
}
