import type { AllowedMimeType } from "./mime-validator";
import { isImageMime } from "./mime-validator";

export interface OptimizedFile {
  buffer: Buffer;
  mimeType: AllowedMimeType | string;
  extension: string;
  sizeBytes: number;
}

const MIME_TO_EXT: Record<string, string> = {
  "image/jpeg":     "jpg",
  "image/png":      "png",
  "image/gif":      "gif",
  "image/webp":     "webp",
  "image/svg+xml":  "svg",
  "application/pdf":"pdf",
};

/**
 * Runs raster images through Sharp (max 1920 px, WebP output).
 * SVG and PDF buffers are returned as-is.
 * Only loaded when actually needed (sharp is a native module).
 */
export async function optimizeFile(
  buffer: Buffer,
  detectedMime: string
): Promise<OptimizedFile> {
  if (isImageMime(detectedMime)) {
    const sharp = (await import("sharp")).default;
    const optimizedBuffer = await sharp(buffer)
      .resize({ width: 1920, height: 1920, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 85 })
      .toBuffer();

    return {
      buffer: optimizedBuffer,
      mimeType: "image/webp",
      extension: "webp",
      sizeBytes: optimizedBuffer.length,
    };
  }

  // SVG / PDF — pass through
  return {
    buffer,
    mimeType: detectedMime,
    extension: MIME_TO_EXT[detectedMime] ?? "bin",
    sizeBytes: buffer.length,
  };
}
