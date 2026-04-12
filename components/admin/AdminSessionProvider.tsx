"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/store/authStore";

interface AdminSessionProviderProps {
  children: React.ReactNode;
}

export function AdminSessionProvider({ children }: AdminSessionProviderProps) {
  const router = useRouter();
  const {
    user,
    isLoading,
    isSessionExpiringSoon,
    sessionExpiresAt,
    initSession,
    refreshSession,
    logout,
  } = useAuthStore();

  // Initialise session from existing __session cookie on first mount.
  useEffect(() => {
    initSession();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Redirect to login when session init completes with no user.
  useEffect(() => {
    if (!isLoading && user === null) {
      router.replace("/auth/login?reason=no_session");
    }
  }, [isLoading, user, router]);

  // Show full-screen loading while session is being verified.
  if (isLoading || user === null) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface-100">
        <div className="flex flex-col items-center gap-3 text-surface-400">
          <svg
            className="h-8 w-8 animate-spin text-primary-500"
            viewBox="0 0 24 24"
            fill="none"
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
          <span className="text-sm">Verifying session…</span>
        </div>
      </div>
    );
  }

  // Compute remaining time for the warning banner
  const remainingMs = sessionExpiresAt ? sessionExpiresAt - Date.now() : 0;
  const remainingMinutes = Math.max(0, Math.ceil(remainingMs / 60000));

  return (
    <>
      {/* Session expiry warning banner */}
      {isSessionExpiringSoon && (
        <div className="fixed top-0 left-0 right-0 z-100 bg-warning-DEFAULT text-white text-sm px-4 py-2 flex items-center justify-between shadow-elevated">
          <span>
            ⚠️ Your session expires in{" "}
            <strong>{remainingMinutes} minute{remainingMinutes !== 1 ? "s" : ""}</strong>.
          </span>
          <div className="flex items-center gap-3">
            <button
              onClick={() => refreshSession()}
              className="underline font-medium hover:no-underline"
            >
              Extend session
            </button>
            <button
              onClick={() => logout().then(() => router.replace("/auth/login"))}
              className="underline font-medium hover:no-underline"
            >
              Sign out
            </button>
          </div>
        </div>
      )}

      {/* Main admin content — shifted down when banner is visible */}
      <div className={isSessionExpiringSoon ? "pt-10" : ""}>
        {children}
      </div>
    </>
  );
}
