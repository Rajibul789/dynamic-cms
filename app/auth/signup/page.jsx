import { Suspense } from 'react';
import SignupForm   from './SignupForm';

export const metadata = { title: 'Create Account' };

export default function SignupPage() {
  return (
    <div
      className="min-h-screen flex items-center justify-center px-4 py-12"
      style={{
        background: 'linear-gradient(135deg, #0f172a 0%, #1e1b4b 50%, #0f172a 100%)',
      }}
    >
      <Suspense
        fallback={
          <div className="flex items-center justify-center">
            <div className="w-10 h-10 border-4 border-white/20 border-t-white
                            rounded-full animate-spin" />
          </div>
        }
      >
        <SignupForm />
      </Suspense>
    </div>
  );
}