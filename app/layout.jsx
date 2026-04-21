import './globals.css';

export const metadata = {
  title: 'Dynamic CMS',
  description: 'Multi-tenant dynamic website system',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}