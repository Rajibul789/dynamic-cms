import { redirect } from 'next/navigation';

// Static — no revalidation needed for a redirect
export const dynamic = 'force-static';

export default function RootPage() {
  redirect('/home');
}