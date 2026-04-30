'use client';

import { useEffect, useState }        from 'react';
import { useForm }                    from 'react-hook-form';
import { zodResolver }                from '@hookform/resolvers/zod';
import { useRouter, useSearchParams } from 'next/navigation';
import Link                           from 'next/link';
import { usePublicAuthStore, ROLE_REDIRECTS } from '@/store/publicAuthStore';
import { loginSchema }                from '@/lib/validators/schemas';

const MAX_ATTEMPTS = 5;
const LOCKOUT_MS   = 15 * 60 * 1000;
const LS_KEY       = 'cms_login_bf';
// Key to track whether the user recently completed a password reset
const RESET_KEY    = 'cms_recent_reset';

function readBF()  { try { return JSON.parse(localStorage.getItem(LS_KEY)    ?? 'null') ?? { count: 0, lockedUntil: null }; } catch { return { count: 0, lockedUntil: null }; } }
function writeBF(v){ try { localStorage.setItem(LS_KEY, JSON.stringify(v)); } catch {} }
function clearBF() { try { localStorage.removeItem(LS_KEY); } catch {} }
function toMMSS(s) { return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }

/**
 * Sets a flag in localStorage indicating a reset was recently requested.
 * Expires after 10 minutes — long enough for the user to check email, reset,
 * and come back. Used to show the post-reset hint on login failure.
 */
function markRecentReset() {
  try {
    localStorage.setItem(RESET_KEY, String(Date.now()));
  } catch {}
}

function wasRecentReset() {
  try {
    const t = parseInt(localStorage.getItem(RESET_KEY) ?? '0', 10);
    return t > 0 && Date.now() - t < 10 * 60 * 1000; // 10-minute window
  } catch { return false; }
}

function clearRecentReset() {
  try { localStorage.removeItem(RESET_KEY); } catch {}
}

export default function LoginForm() {
  const router       = useRouter();
  const searchParams = useSearchParams();
  const redirectTo   = searchParams.get('redirect');
  // Detect if user arrived from the forgot-password flow
  const fromReset    = searchParams.get('from') === 'reset';

  const { login } = usePublicAuthStore();

  const [serverError,      setServerError]      = useState('');
  const [showResetHint,    setShowResetHint]     = useState(false);
  const [isLocked,         setIsLocked]          = useState(false);
  const [lockSeconds,      setLockSeconds]       = useState(0);
  const [submitting,       setSubmitting]        = useState(false);

  const { register, handleSubmit, formState: { errors } } = useForm({
    resolver: zodResolver(loginSchema),
  });

  // On mount: check for lockout + check if user recently reset their password
  useEffect(() => {
    const bf = readBF();
    if (bf.lockedUntil && Date.now() < bf.lockedUntil) {
      setIsLocked(true);
      setLockSeconds(Math.ceil((bf.lockedUntil - Date.now()) / 1000));
    } else if (bf.lockedUntil) {
      clearBF();
    }

    // Show the reset hint banner if the user came from the reset flow
    if (fromReset || wasRecentReset()) {
      setShowResetHint(true);
    }
  }, [fromReset]);

  // Countdown while locked
  useEffect(() => {
    if (!isLocked) return;
    const id = setInterval(() => {
      const bf = readBF();
      if (!bf.lockedUntil || Date.now() >= bf.lockedUntil) {
        clearBF();
        setIsLocked(false);
        setLockSeconds(0);
        setServerError('');
      } else {
        setLockSeconds(Math.ceil((bf.lockedUntil - Date.now()) / 1000));
      }
    }, 1000);
    return () => clearInterval(id);
  }, [isLocked]);

  async function onSubmit({ email, password }) {
    if (isLocked) return;
    setSubmitting(true);
    setServerError('');

    try {
      const user = await login(email, password);
      clearBF();
      clearRecentReset();

      const destination = redirectTo ?? ROLE_REDIRECTS[user.role] ?? '/auth/login';
      router.replace(destination);
    } catch (err) {
      const bf = readBF();
      bf.count = (bf.count ?? 0) + 1;

      if (bf.count >= MAX_ATTEMPTS) {
        bf.lockedUntil = Date.now() + LOCKOUT_MS;
        bf.count       = 0;
        writeBF(bf);
        setIsLocked(true);
        setLockSeconds(Math.ceil(LOCKOUT_MS / 1000));
      } else {
        writeBF(bf);
        const left     = MAX_ATTEMPTS - bf.count;
        const isWrongPw =
          err.code === 'auth/wrong-password' ||
          err.code === 'auth/invalid-credential' ||
          err.message?.toLowerCase().includes('password') ||
          err.message?.toLowerCase().includes('credential');

        let msg = isWrongPw
          ? `Incorrect password. ${left} attempt(s) remaining.`
          : `${err.message || 'Login failed.'} ${left} attempt(s) remaining.`;

        setServerError(msg);

        // If user recently reset their password, also surface the delay hint
        if (isWrongPw && wasRecentReset()) {
          setShowResetHint(true);
        }
      }
    } finally {
      setSubmitting(false);
    }
  }

  const inputCls =
    'w-full px-4 py-3 rounded-xl bg-admin-bg border border-admin-border text-admin-text text-sm ' +
    'placeholder-admin-muted/40 focus:outline-none focus:ring-2 focus:ring-brand-500 ' +
    'focus:border-transparent disabled:opacity-40 disabled:cursor-not-allowed transition-colors';

  return (
    <div className="w-full max-w-md">

      {/* Header */}
      <div className="text-center mb-8">
        <div className="inline-flex items-center justify-center w-16 h-16 bg-brand-600
                        rounded-2xl mb-4 shadow-lg">
          <svg className="w-9 h-9 text-white" fill="none" viewBox="0 0 24 24"
               stroke="currentColor" strokeWidth={1.5}>
            <path strokeLinecap="round" strokeLinejoin="round"
              d="M16.5 10.5V6.75a4.5 4.5 0 10-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 002.25-2.25v-6.75a2.25 2.25 0 00-2.25-2.25H6.75a2.25 2.25 0 00-2.25 2.25v6.75a2.25 2.25 0 002.25 2.25z" />
          </svg>
        </div>
        <h1 className="text-3xl font-bold text-admin-text tracking-tight">Sign In</h1>
        <p className="text-admin-muted mt-2 text-sm">
          Admin, customer, or worker — sign in to your account
        </p>
      </div>

      <div className="bg-admin-card border border-admin-border rounded-2xl p-8 shadow-xl">

        {/* Post-reset delay hint — shown when user recently reset their password */}
        {showResetHint && (
          <div className="mb-5 rounded-xl bg-blue-500/10 border border-blue-500/20 p-4
                          animate-fade-in">
            <div className="flex items-start gap-3">
              <span className="text-blue-400 text-lg shrink-0">ℹ</span>
              <div>
                <p className="text-blue-300 text-sm font-semibold mb-1">
                  Recently reset your password?
                </p>
                <p className="text-blue-300/80 text-xs leading-relaxed">
                  If you just reset your password, please wait a few seconds before
                  logging in again. Firebase updates your password immediately and
                  invalidates the old one — but your browser may briefly cache your
                  previous session. If login fails, wait 5–10 seconds and try once more.
                </p>
              </div>
              <button
                onClick={() => setShowResetHint(false)}
                className="text-blue-400/60 hover:text-blue-400 transition-colors shrink-0 -mt-0.5"
                aria-label="Dismiss"
              >
                ×
              </button>
            </div>
          </div>
        )}

        {/* Lockout banner */}
        {isLocked && (
          <div className="mb-6 rounded-xl bg-red-500/10 border border-red-500/25 p-4">
            <p className="font-semibold text-red-400 mb-1">Account Temporarily Locked</p>
            <p className="text-red-300 text-sm">
              5 failed attempts. Try again in{' '}
              <span className="font-mono font-bold text-red-200">
                {toMMSS(lockSeconds)}
              </span>.
            </p>
          </div>
        )}

        {/* Login failure error */}
        {serverError && !isLocked && (
          <div className="mb-5 rounded-xl bg-red-500/10 border border-red-500/20
                          px-4 py-3 animate-fade-in">
            <p className="text-red-400 text-sm">{serverError}</p>
            {/* Contextual post-reset hint inline with the error */}
            {showResetHint && (
              <p className="text-red-300/70 text-xs mt-1.5 leading-relaxed">
                If you just reset your password, please wait a few seconds and try again.
              </p>
            )}
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">

          {/* Email */}
          <div>
            <label htmlFor="email"
                   className="block text-sm font-medium text-admin-muted mb-1.5">
              Email address
            </label>
            <input
              id="email"
              type="email"
              autoComplete="email"
              disabled={isLocked || submitting}
              placeholder="you@example.com"
              {...register('email')}
              className={inputCls}
            />
            {errors.email && (
              <p className="mt-1.5 text-xs text-red-400">{errors.email.message}</p>
            )}
          </div>

          {/* Password */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="password"
                     className="block text-sm font-medium text-admin-muted">
                Password
              </label>
              {/* "Forgot Password?" link — placed next to the label */}
              <Link
                href="/auth/forgot-password"
                className="text-xs text-brand-400 hover:text-brand-300 font-medium
                           transition-colors"
              >
                Forgot password?
              </Link>
            </div>
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              disabled={isLocked || submitting}
              placeholder="••••••••"
              {...register('password')}
              className={inputCls}
            />
            {errors.password && (
              <p className="mt-1.5 text-xs text-red-400">{errors.password.message}</p>
            )}
          </div>

          {/* Submit */}
          <button
            type="submit"
            disabled={isLocked || submitting}
            className="w-full py-3 bg-brand-600 hover:bg-brand-700 text-white font-semibold
                       rounded-xl transition-colors disabled:opacity-40 disabled:cursor-not-allowed
                       flex items-center justify-center gap-2 text-sm"
          >
            {submitting ? (
              <>
                <span className="w-4 h-4 border-2 border-white/30 border-t-white
                                 rounded-full animate-spin" />
                Signing in…
              </>
            ) : 'Sign in'}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-admin-muted">
          Don't have an account?{' '}
          <Link href="/auth/signup"
                className="text-brand-400 hover:text-brand-300 font-semibold transition-colors">
            Create one
          </Link>
        </p>
      </div>
    </div>
  );
}