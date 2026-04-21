import { Suspense } from 'react';
import LoginForm   from './LoginForm';

export const metadata = { title: 'Sign In — Admin Panel' };

export default function LoginPage() {
  return (
    <div className="min-h-screen bg-admin-bg flex items-center justify-center px-4">
      <Suspense
        fallback={
          <div className="flex items-center justify-center">
            <div className="w-10 h-10 border-4 border-brand-500/30 border-t-brand-500 rounded-full animate-spin" />
          </div>
        }
      >
        <LoginForm />
      </Suspense>
    </div>
  );
}