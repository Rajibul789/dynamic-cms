//667"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useAuthStore } from "@/store/authStore";
import { LoginSchema, type LoginInput } from "@/lib/validators/schemas";
import { LockoutError } from "@/lib/adapters/types";

// ── Lockout countdown hook ────────────────────────────────────────────────────

function useLockoutCountdown(lockedUntil: number | null): string {
  const [display, setDisplay] = useState<string>("");

  useEffect(() => {
    if (!lockedUntil) {
      setDisplay("");
      return;
    }

    function tick() {
      const remaining = lockedUntil! - Date.now();
      if (remaining <= 0) {
        setDisplay("");
        return;
      }
      const totalSeconds = Math.ceil(remaining / 1000);
      const minutes = Math.floor(totalSeconds / 60);
      const seconds = totalSeconds % 60;
      setDisplay(
        `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`
      );
    }

    tick();
    const intervalId = setInterval(tick, 1000);
    return () => clearInterval(intervalId);
  }, [lockedUntil]);

  return display;
}

// ── Component ─────────────────────────────────────────────────────────────────

export default function LoginPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectTo = searchParams.get("redirect") ?? "/dashboard";
  const sessionReason = searchParams.get("reason");

  const { login, isLoading, loginError, lockedUntil, clearLoginError, user } =
    useAuthStore();

  const countdown = useLockoutCountdown(lockedUntil);

  const {
    register,
    handleSubmit,
    formState: { errors },
    setFocus,
  } = useForm<LoginInput>({
    resolver: zodResolver(LoginSchema),
    defaultValues: { email: "", password: "" },
  });

  // If the user is already authenticated, skip the login page entirely.
  useEffect(() => {
    if (user) {
      router.replace(redirectTo);
    }
  }, [user, router, redirectTo]);

  const onSubmit = async (data: LoginInput) => {
    clearLoginError();
    try {
      await login(data.email, data.password);
      router.replace(redirectTo);
    } catch (err) {
      // On non-lockout errors, move focus to the password field so the user
      // can immediately re-type without manually tapping the field.
      if (!(err instanceof LockoutError)) {
        setFocus("password");
      }
    }
  };

  const sessionExpiredMessage =
    sessionReason === "session_expired"
      ? "Your session has expired. Please sign in again."
      : sessionReason === "no_session"
      ? "Please sign in to access the admin panel."
      : null;

  const isLocked = lockedUntil !== null && lockedUntil > Date.now();

  return (
    <div className="min-h-screen flex items-center justify-center bg-surface-100 px-4">
      <div className="w-full max-w-md">

        {/* Branding header */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-primary-600 text-white text-2xl font-bold mb-4 shadow-elevated">
            ⚡
          </div>
          <h1 className="text-2xl font-bold text-surface-900">Admin Panel</h1>
          <p className="text-sm text-surface-500 mt-1">
            Sign in to manage your site
          </p>
        </div>

        <div className="card shadow-elevated">

          {/* Session expiry notice — shown when redirected from a protected route */}
          {sessionExpiredMessage && !loginError && (
            <div className="mb-6 rounded-lg bg-warning-light border border-warning-DEFAULT/30 px-4 py-3 text-sm text-warning-dark flex items-start gap-2">
              <span className="mt-0.5 shrink-0" aria-hidden="true">⚠️</span>
              <span>{sessionExpiredMessage}</span>
            </div>
          )}

          {/* Lockout message with live countdown */}
          {isLocked && lockedUntil && (
            <div
              className="mb-6 rounded-lg bg-danger-light border border-danger-DEFAULT/30 px-4 py-3 text-sm text-danger-dark"
              role="alert"
            >
              <p className="font-medium">Account temporarily locked</p>
              <p className="mt-1">
                Too many failed attempts. Try again in{" "}
                <span className="font-mono font-bold">{countdown}</span>
              </p>
            </div>
          )}

          {/* Generic error (wrong password, server error, etc.) */}
          {loginError && !isLocked && (
            <div
              className="mb-6 rounded-lg bg-danger-light border border-danger-DEFAULT/30 px-4 py-3 text-sm text-danger-dark flex items-start gap-2"
              role="alert"
            >
              <span className="mt-0.5 shrink-0" aria-hidden="true">✕</span>
              <span>{loginError}</span>
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">

            {/* Email field */}
            {/* FIX (Issue #6): Use the standard spread pattern from react-hook-form.
                The original code used a complex dual-ref callback that:
                  1. Called register("email").ref(el) — creating a new RHF field
                     registration object on every render, re-registering the field
                     and potentially resetting its validation state.
                  2. Stored the element in emailRef — which was never read anywhere
                     in the component (dead code).
                The simple {...register("email")} spread is the documented pattern
                and correctly wires up RHF's ref, onChange, onBlur, and name. */}
            <div>
              <label htmlFor="email" className="form-label">
                Email address
              </label>
              <input
                id="email"
                type="email"
                autoComplete="email"
                disabled={isLoading || isLocked}
                className="form-input"
                placeholder="admin@example.com"
                {...register("email")}
              />
              {errors.email && (
                <p className="form-error" role="alert">
                  <span aria-hidden="true">✕</span> {errors.email.message}
                </p>
              )}
            </div>

            {/* Password field */}
            <div>
              <label htmlFor="password" className="form-label">
                Password
              </label>
              <input
                id="password"
                type="password"
                autoComplete="current-password"
                disabled={isLoading || isLocked}
                className="form-input"
                placeholder="••••••••"
                {...register("password")}
              />
              {errors.password && (
                <p className="form-error" role="alert">
                  <span aria-hidden="true">✕</span> {errors.password.message}
                </p>
              )}
            </div>

            {/* Submit button */}
            <button
              type="submit"
              disabled={isLoading || isLocked}
              className="btn-primary w-full py-3 text-base"
            >
              {isLoading ? (
                <span className="flex items-center justify-center gap-2">
                  <svg
                    className="h-4 w-4 animate-spin"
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
                  Signing in…
                </span>
              ) : isLocked ? (
                `Locked — ${countdown}`
              ) : (
                "Sign in"
              )}
            </button>

          </form>
        </div>

        <p className="text-center text-xs text-surface-400 mt-6">
          Admin access only. Unauthorised access is prohibited.
        </p>

      </div>
    </div>
  );
}
