import './globals.css';
import OfflineDetector from '@/components/shared/OfflineDetector';

export const metadata = {
  title: 'Dynamic CMS',
  description: 'Multi-tenant dynamic website system',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body><OfflineDetector />{children}</body>
    </html>
  );
}