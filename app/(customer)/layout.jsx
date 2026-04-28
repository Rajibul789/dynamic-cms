'use client';

import { useEffect }          from 'react';
import { useRouter }          from 'next/navigation';
import { usePublicAuthStore } from '@/store/publicAuthStore';

export default function CustomerLayout({ children }) {
  const router = useRouter();
  const { user, isLoading, initialize } = usePublicAuthStore();

  useEffect(() => {
    initialize();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (isLoading) return;
    if (!user) {
      router.replace('/auth/login?redirect=/customer-dashboard');
      return;
    }
    if (user.role !== 'customer') {
      const redirects = {
        admin: '/dashboard', superadmin: '/dashboard', editor: '/dashboard',
        worker: '/worker-dashboard',
      };
      router.replace(redirects[user.role] ?? '/auth/login');
    }
  }, [isLoading, user, router]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="w-10 h-10 border-4 border-blue-200 border-t-blue-600
                        rounded-full animate-spin" />
      </div>
    );
  }

  if (!user || user.role !== 'customer') return null;

  return (
    <div className="min-h-screen bg-gray-50 text-gray-900">
      {children}
    </div>
  );
}