import PublicNav from '@/components/public/PublicNav';

export const metadata = {
  description: 'HYS Services — Find skilled home service professionals near you.',
};

export default function PublicLayout({ children }) {
  return (
    <div className="min-h-screen flex flex-col bg-gray-50">

      {/* Sticky navigation */}
      <PublicNav />

      {/* Page content */}
      <main className="flex-1">
        {children}
      </main>

      {/* Footer */}
      <footer className="bg-white border-t border-gray-100 mt-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
          <div className="flex flex-col sm:flex-row items-start sm:items-center
                          justify-between gap-6">

            {/* Brand */}
            <div>
              <p className="font-extrabold text-lg text-gray-900">
                HYS<span className="text-blue-600">.</span> Services
              </p>
              <p className="text-gray-400 text-sm mt-0.5">
                Connecting skilled professionals with customers.
              </p>
            </div>

            {/* Links */}
            <nav className="flex flex-wrap gap-4 sm:gap-6">
              {[
                { href: '/',               label: 'Home'         },
                { href: '/services',       label: 'Find Workers' },
                { href: '/auth/signup',    label: 'Join as Worker'},
                { href: '/auth/login',     label: 'Sign In'      },
              ].map(({ href, label }) => (
                <a
                  key={href}
                  href={href}
                  className="text-gray-400 hover:text-gray-700 text-sm transition-colors"
                >
                  {label}
                </a>
              ))}
            </nav>
          </div>

          <div className="mt-6 pt-6 border-t border-gray-100 flex flex-col sm:flex-row
                          items-center justify-between gap-2">
            <p className="text-gray-400 text-xs">
              © {new Date().getFullYear()} HYS Services. All rights reserved.
            </p>
            <p className="text-gray-400 text-xs">
              Secure payments · Verified professionals · 24/7 support
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}