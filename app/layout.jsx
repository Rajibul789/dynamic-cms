import './globals.css';
import OfflineDetector from '@/components/shared/OfflineDetector';
import ErrorProvider   from '@/components/shared/ErrorProvider';

export const metadata = {
  title: 'Dynamic CMS',
  description: 'Multi-tenant dynamic website system',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        {/*
          ErrorProvider wraps the entire app.
          • Intercepts window.onerror + unhandledrejection
          • Listens for hys:error custom events from React boundaries & stores
          • Shows floating ErrorPanel when errors are detected
          • Toggle: localStorage.setItem('hys_error_reveal', 'false') to hide details
        */}
        <ErrorProvider>
          <OfflineDetector />
          {children}
        </ErrorProvider>
      </body>
    </html>
  );
}