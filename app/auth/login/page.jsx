import { Suspense }  from 'react';
import LoginForm     from './LoginForm';

export const metadata = { title: 'Sign In' };

export default function LoginPage() {
  return (
    <div
      className="min-h-screen flex items-center justify-center px-4 py-12 bg-admin-bg"
    >
      <Suspense
        fallback={
          <div className="flex items-center justify-center">
            <div className="w-10 h-10 border-4 border-white/20 border-t-white
                            rounded-full animate-spin" />
          </div>
        }
      >
        <LoginForm />
      </Suspense>
    </div>
  );
}