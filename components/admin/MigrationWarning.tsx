"use client";

import { useEffect, useState } from "react";

const STORAGE_KEY = "cms_last_known_backend_mode";

export function MigrationWarning() {
  const [warning, setWarning] = useState<{
    from: string;
    to: string;
  } | null>(null);
  const [dismissed, setDismissed] = useState(false);

  const currentMode = process.env.NEXT_PUBLIC_BACKEND_MODE ?? "firebase";

  useEffect(() => {
    try {
      const lastMode = localStorage.getItem(STORAGE_KEY);
      if (lastMode && lastMode !== currentMode) {
        setWarning({ from: lastMode, to: currentMode });
      } else {
        // Record the current mode as the baseline
        localStorage.setItem(STORAGE_KEY, currentMode);
      }
    } catch {
      // localStorage not available (SSR or private browsing)
    }
  }, [currentMode]);

  const acknowledge = () => {
    try {
      localStorage.setItem(STORAGE_KEY, currentMode);
    } catch {
      // ignore
    }
    setDismissed(true);
  };

  if (!warning || dismissed) return null;

  return (
    <div
      className="rounded-xl border border-warning-DEFAULT/40 bg-warning-light p-5 text-sm"
      role="alert"
    >
      <div className="flex items-start gap-3">
        <span className="text-2xl shrink-0" aria-hidden="true">
          ⚠️
        </span>
        <div className="flex-1">
          <p className="font-semibold text-warning-dark text-base">
            Backend mode change detected
          </p>
          <p className="mt-1.5 text-warning-dark/90 leading-relaxed">
            The backend was previously running in{" "}
            <strong>{warning.from}</strong> mode. It is now configured for{" "}
            <strong>{warning.to}</strong> mode.
          </p>
          <p className="mt-2 text-warning-dark/80 leading-relaxed">
            Data from the previous backend is <strong>not</strong> migrated
            automatically. Your existing {warning.from === "firebase"
              ? "Firestore"
              : "MySQL"}{" "}
            content is unaffected, but the current mode will read from and
            write to{" "}
            {warning.to === "firebase" ? "Firestore" : "MySQL"} exclusively.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <button
              onClick={acknowledge}
              className="btn-secondary text-xs py-1.5 px-3"
            >
              I understand — dismiss
            </button>
            
              href="https://github.com/your-repo/wiki/data-migration"
              target="_blank"
              rel="noopener noreferrer"
              className="btn-ghost text-xs py-1.5 px-3 text-warning-dark hover:bg-warning-DEFAULT/20"
            >
              Migration guide ↗
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
