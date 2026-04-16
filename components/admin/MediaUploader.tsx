"use client";

import { useRef, useState, useCallback } from "react";
import { useMediaStore } from "@/store/mediaStore";

const ALLOWED_TYPES = [
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
  "image/svg+xml",
  "application/pdf",
];
const MAX_BYTES = 5 * 1024 * 1024;

export function MediaUploader() {
  const { uploadFile, isUploading } = useMediaStore();
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // FIX (Issue #3): Hold the last failed file so the retry button can
  // re-attempt the upload without the user having to re-select the file.
  const [failedFile, setFailedFile] = useState<File | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);

  const validate = (file: File): string | null => {
    if (!ALLOWED_TYPES.includes(file.type)) {
      return `"${file.type}" is not allowed. Accepted: JPEG, PNG, GIF, WebP, SVG, PDF.`;
    }
    if (file.size > MAX_BYTES) {
      return `File is ${(file.size / 1024 / 1024).toFixed(1)} MB — maximum is 5 MB.`;
    }
    return null;
  };

  const attemptUpload = useCallback(
    async (file: File) => {
      const validationErr = validate(file);
      if (validationErr) {
        setError(validationErr);
        setFailedFile(null);
        return;
      }

      setError(null);
      setFailedFile(null);

      const result = await uploadFile(file);

      if (!result) {
        // uploadFile returned null — the mediaStore already showed a toast,
        // but we also set local state so the retry button appears.
        setError("Upload failed. Check your connection and try again.");
        setFailedFile(file);
      }
    },
    [uploadFile]
  );

  const handleFiles = useCallback(
    async (files: FileList | null) => {
      if (!files || files.length === 0) return;
      await attemptUpload(files[0]!);
    },
    [attemptUpload]
  );

  const handleRetry = async () => {
    if (!failedFile) return;
    await attemptUpload(failedFile);
  };

  return (
    <div>
      {/* Drop zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          handleFiles(e.dataTransfer.files);
        }}
        onClick={() => {
          if (!isUploading) inputRef.current?.click();
        }}
        role="button"
        tabIndex={0}
        aria-label="Upload file — click or drag and drop"
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") inputRef.current?.click();
        }}
        className={[
          "border-2 border-dashed rounded-xl p-8 text-center transition-colors",
          isDragging
            ? "border-primary-500 bg-primary-50"
            : "border-surface-300 hover:border-primary-400 hover:bg-surface-50",
          isUploading ? "pointer-events-none opacity-60 cursor-not-allowed" : "cursor-pointer",
        ].join(" ")}
      >
        {isUploading ? (
          <div className="flex flex-col items-center gap-2 text-surface-500">
            <svg
              className="h-8 w-8 animate-spin text-primary-500"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
            >
              <circle
                className="opacity-25"
                cx="12"
                cy="12"
                r="10"
                stroke="currentColor"
                strokeWidth="4"
              />
              <path
                className="opacity-75"
                fill="currentColor"
                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
              />
            </svg>
            <span className="text-sm font-medium">Uploading…</span>
            <span className="text-xs text-surface-400">
              {failedFile
                ? failedFile.name
                : "Please wait"}
            </span>
          </div>
        ) : (
          <>
            <div className="text-4xl mb-2" aria-hidden="true">
              ☁️
            </div>
            <p className="text-sm font-medium text-surface-700">
              Drop a file here or{" "}
              <span className="text-primary-600 underline">browse</span>
            </p>
            <p className="text-xs text-surface-400 mt-1">
              JPEG · PNG · GIF · WebP · SVG · PDF — max 5 MB
            </p>
          </>
        )}
      </div>

      {/* Error state with retry button */}
      {error && !isUploading && (
        <div className="mt-3 rounded-lg bg-danger-light border border-danger-DEFAULT/30 px-4 py-3">
          <div className="flex items-start gap-2">
            <span
              className="text-danger-DEFAULT mt-0.5 shrink-0 font-bold"
              aria-hidden="true"
            >
              ✕
            </span>
            <div className="flex-1 min-w-0">
              <p className="text-sm text-danger-dark">{error}</p>
              {failedFile && (
                <p className="text-xs text-danger-dark/70 mt-0.5 truncate">
                  File: {failedFile.name} (
                  {(failedFile.size / 1024).toFixed(0)} KB)
                </p>
              )}
            </div>
          </div>

          {/* FIX (Issue #3): Retry button — re-attempts with the same file object */}
          {failedFile && (
            <div className="mt-3 flex items-center gap-3">
              <button
                type="button"
                onClick={handleRetry}
                disabled={isUploading}
                className="btn-primary text-xs py-1.5 px-3"
              >
                ↺ Try Again
              </button>
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setFailedFile(null);
                }}
                className="btn-secondary text-xs py-1.5 px-3"
              >
                Dismiss
              </button>
            </div>
          )}
        </div>
      )}

      {/* Hidden file input */}
      <input
        ref={inputRef}
        type="file"
        accept={ALLOWED_TYPES.join(",")}
        className="hidden"
        aria-hidden="true"
        onChange={(e) => handleFiles(e.target.files)}
      />
    </div>
  );
}
