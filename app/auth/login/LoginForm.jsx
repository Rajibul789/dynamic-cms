'use client';

import { useEffect, useState }        from 'react';
import { useForm }                    from 'react-hook-form';
import { zodResolver }                from '@hookform/resolvers/zod';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuthStore }               from '@/store/authStore';
import { loginSchema }                from '@/lib/validators/schemas';

const MAX_ATTEMPTS = 5;
const LOCKOUT_MS   = 15 * 60 * 1000;
const LS_KEY       = 'cms_login_bf';

function readBF()  { try { return JSON.parse(localStorage.getItem(LS_KEY) ?? 'null') ?? { count: 0, lockedUntil: null }; } catch { return { count: 0, lockedUntil: null }; } }
function writeBF(v){ try { localStorage.setItem(LS_KEY, JSON.stringify(v)); } catch {} }
function clearBF() { try { localStorage.removeItem(LS_KEY); } catch {} }

function toMMSS(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export default function LoginForm() {
  const router       = useRouter();
  const searchParams = useSearchParams();
  const redirectTo   = searchParams.get('redirect') || '/dashboard';
  const login        = useAuthStore((s) => s.login);

  const [serverError, setServerError] = useState('');
  const [isLocked,    setIsLocked]    = useState(false);
  const [lockSeconds, setLockSeconds] = useState(0);
  const [submitting,  setSubmitting]  = useState(false);

  const { register, handleSubmit, formState: { errors } } = useForm({
    resolver: zodResolver(loginSchema),
  });

  useEffect(() => {
    const bf = readBF();
    if (bf.lockedUntil && Date.now() < bf.lockedUntil) {
      setIsLocked(true);
      setLockSeconds(Math.ceil((bf.lockedUntil - Date.now()) / 1000));
    } else if (bf.lockedUntil) {
      clearBF();
    }
  }, []);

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
      await login(email, password);
      clearBF();
      router.replace(redirectTo);
    } catch (err) {
      const bf   = readBF();
      bf.count   = (bf.count ?? 0) + 1;
      if (bf.count >= MAX_ATTEMPTS) {
        bf.lockedUntil = Date.now() + LOCKOUT_MS;
        bf.count       = 0;
        writeBF(bf);
        setIsLocked(true);
        setLockSeconds(Math.ceil(LOCKOUT_MS / 1000));
        setServerError('');
      } else {
        writeBF(bf);
        const left = MAX_ATTEMPTS - bf.count;
        const base = err.message?.toLowerCase().includes('invalid')
          ? 'Incorrect email or password.'
          : (err.message || 'Login failed.');
        setServerError(`${base} ${left} attempt(s) remaining.`);
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="w-full max-w-md">
      <div className="text-center mb-8">
        <div className="inline-flex items-center justify-center w-16 h-16 bg-brand-600 rounded-2xl mb-4 shadow-lg">
          <svg className="w-9 h-9 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
            <path strokeLinecap="round" strokeLinejoin="round"
              d="M16.5 10.5V6.75a4.5 4.5 0 10-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 002.25-2.25v-6.75a2.25 2.25 0 00-2.25-2.25H6.75a2.25 2.25 0 00-2.25 2.25v6.75a2.25 2.25 0 002.25 2.25z" />
          </svg>
        </div>
        <h1 className="text-3xl font-bold text-admin-text tracking-tight">Admin Panel</h1>
        <p className="text-admin-muted mt-2 text-sm">Sign in to manage your website</p>
      </div>

      <div className="bg-admin-card border border-admin-border rounded-2xl p-8 shadow-xl">
        {isLocked && (
          <div className="mb-6 rounded-xl bg-red-500/10 border border-red-500/25 p-4">
            <div className="flex items-center gap-2 mb-1">
              <svg className="w-5 h-5 text-red-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round"
                  d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
              </svg>
              <span className="font-semibold text-red-400">Account Temporarily Locked</span>
            </div>
            <p className="text-red-300 text-sm">
              5 failed attempts. Try again in{' '}
              <span className="font-mono font-bold text-red-200">{toMMSS(lockSeconds)}</span>.
            </p>
          </div>
        )}

        {serverError && !isLocked && (
          <div className="mb-5 rounded-lg bg-red-500/10 border border-red-500/20 px-4 py-3 text-red-400 text-sm">
            {serverError}
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
          <div>
            <label htmlFor="email" className="block text-sm font-medium text-admin-muted mb-1.5">Email address</label>
            <input
              id="email" type="email" autoComplete="email"
              disabled={isLocked || submitting} placeholder="admin@example.com"
              {...register('email')}
              className="w-full px-4 py-3 rounded-lg bg-admin-bg border border-admin-border text-admin-text
                         placeholder-admin-muted/40 text-sm focus:outline-none focus:ring-2
                         focus:ring-brand-500 focus:border-transparent disabled:opacity-40
                         disabled:cursor-not-allowed transition-colors"
            />
            {errors.email && <p className="mt-1.5 text-xs text-red-400">{errors.email.message}</p>}
          </div>

          <div>
            <label htmlFor="password" className="block text-sm font-medium text-admin-muted mb-1.5">Password</label>
            <input
              id="password" type="password" autoComplete="current-password"
              disabled={isLocked || submitting} placeholder="••••••••"
              {...register('password')}
              className="w-full px-4 py-3 rounded-lg bg-admin-bg border border-admin-border text-admin-text
                         placeholder-admin-muted/40 text-sm focus:outline-none focus:ring-2
                         focus:ring-brand-500 focus:border-transparent disabled:opacity-40
                         disabled:cursor-not-allowed transition-colors"
            />
            {errors.password && <p className="mt-1.5 text-xs text-red-400">{errors.password.message}</p>}
          </div>

          <button
            type="submit" disabled={isLocked || submitting}
            className="w-full py-3 px-4 bg-brand-600 hover:bg-brand-700 active:bg-brand-800
                       text-white text-sm font-semibold rounded-lg transition-colors
                       focus:outline-none focus:ring-2 focus:ring-brand-500 focus:ring-offset-2
                       focus:ring-offset-admin-card disabled:opacity-40 disabled:cursor-not-allowed
                       flex items-center justify-center gap-2"
          >
            {submitting ? (
              <>
                <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" aria-hidden="true" />
                Signing in…
              </>
            ) : 'Sign in'}
          </button>
        </form>
      </div>
    </div>
  );
}