// Magic-number byte sequences for each allowed type
const SIGNATURES: Array<{
  mime: string;
  bytes: number[];
  offset?: number;
  secondaryBytes?: number[];
  secondaryOffset?: number;
}> = [
  { mime: "image/jpeg",      bytes: [0xff, 0xd8, 0xff] },
  { mime: "image/png",       bytes: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] },
  { mime: "image/gif",       bytes: [0x47, 0x49, 0x46, 0x38] },
  {
    mime: "image/webp",
    bytes: [0x52, 0x49, 0x46, 0x46],
    secondaryBytes: [0x57, 0x45, 0x42, 0x50],
    secondaryOffset: 8,
  },
  { mime: "application/pdf", bytes: [0x25, 0x50, 0x44, 0x46] },
];

export const ALLOWED_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
  "image/svg+xml",
  "application/pdf",
] as const;

export type AllowedMimeType = (typeof ALLOWED_MIME_TYPES)[number];

/**
 * Reads up to the first 32 bytes of a buffer and matches against known magic
 * numbers. SVG is detected by text-content inspection since it has no magic bytes.
 */
export function detectMimeType(buffer: Buffer): AllowedMimeType | null {
  for (const sig of SIGNATURES) {
    const offset = sig.offset ?? 0;
    const match = sig.bytes.every(
      (byte, i) => buffer[offset + i] === byte
    );
    if (!match) continue;

    if (sig.secondaryBytes && sig.secondaryOffset !== undefined) {
      const secondary = sig.secondaryBytes.every(
        (byte, i) => buffer[sig.secondaryOffset! + i] === byte
      );
      if (!secondary) continue;
    }

    return sig.mime as AllowedMimeType;
  }

  // SVG: XML text file — check for <svg or <?xml…svg in the first 512 bytes
  const text = buffer.slice(0, 512).toString("utf-8").toLowerCase();
  if (
    text.trimStart().startsWith("<svg") ||
    (text.includes("<?xml") && text.includes("svg"))
  ) {
    return "image/svg+xml";
  }

  return null;
}

/**
 * Validates a file buffer for the server-side upload pipeline.
 * Returns the server-detected MIME type; throws if the type is not allowed
 * or cannot be determined from the bytes.
 */
export function validateMimeType(buffer: Buffer): AllowedMimeType {
  const detected = detectMimeType(buffer);

  if (!detected) {
    throw new Error(
      "Could not determine file type from content. " +
        `Allowed: ${ALLOWED_MIME_TYPES.join(", ")}`
    );
  }

  return detected;
}

export function isImageMime(mime: string): boolean {
  return mime.startsWith("image/") && mime !== "image/svg+xml";
}
