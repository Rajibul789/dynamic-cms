import { notFound }    from 'next/navigation';
import SectionRenderer from '@/components/public/SectionRenderer';

const MODE = process.env.NEXT_PUBLIC_BACKEND_MODE;

// ISR: regenerate every 60 seconds in server mode.
// In firebase mode the client component handles real-time via onSnapshot.
export const revalidate = 60;

// ─── Data fetching helpers ─────────────────────────────────────────────────────

async function fetchPageBySlug(slug) {
  if (MODE === 'server') {
    const prisma = (await import('@/lib/prisma/client')).default;
    return prisma.page.findFirst({
      where: { slug, isPublished: true, deletedAt: null },
    });
  }

  if (MODE === 'firebase') {
    const { db }          = await import('@/lib/firebase/config');
    const { collection, query, where, getDocs, limit } = await import('firebase/firestore');
    const q    = query(
      collection(db, 'pages'),
      where('slug',        '==', slug),
      where('isPublished', '==', true),
      where('deletedAt',   '==', null),
      limit(1),
    );
    const snap = await getDocs(q);
    if (snap.empty) return null;
    const d = snap.docs[0];
    return { id: d.id, ...d.data() };
  }

  return null;
}

async function hasAnyPublishedPage() {
  if (MODE === 'server') {
    const prisma = (await import('@/lib/prisma/client')).default;
    const count  = await prisma.page.count({
      where: { isPublished: true, deletedAt: null },
    });
    return count > 0;
  }

  if (MODE === 'firebase') {
    const { db }          = await import('@/lib/firebase/config');
    const { collection, query, where, getDocs, limit } = await import('firebase/firestore');
    const q    = query(
      collection(db, 'pages'),
      where('isPublished', '==', true),
      where('deletedAt',   '==', null),
      limit(1),
    );
    const snap = await getDocs(q);
    return !snap.empty;
  }

  return false;
}

// ─── Metadata ──────────────────────────────────────────────────────────────────

export async function generateMetadata({ params }) {
  const page = await fetchPageBySlug(params.slug);

  if (!page) {
    return {
      title:       'Page Not Found',
      description: 'The page you are looking for does not exist.',
    };
  }

  return {
    title:       page.title,
    description: page.metaDescription ?? '',
    openGraph: {
      title:       page.title,
      description: page.metaDescription ?? '',
      type:        'website',
    },
  };
}

// ─── Coming Soon component ─────────────────────────────────────────────────────

function ComingSoonPage() {
  return (
    <div className="min-h-[70vh] flex flex-col items-center justify-center px-4 text-center">
      <div className="max-w-md">
        <div
          className="w-20 h-20 rounded-2xl flex items-center justify-center text-white text-3xl mx-auto mb-6"
          style={{ backgroundColor: 'var(--color-brand, #3B82F6)' }}
        >
          🚀
        </div>
        <h1 className="text-4xl font-bold text-gray-900 mb-4">Coming Soon</h1>
        <p className="text-gray-500 text-lg leading-relaxed">
          We're working on something great. Check back soon!
        </p>
      </div>
    </div>
  );
}

// ─── Normalized sections helper ────────────────────────────────────────────────

function normalizeSections(page) {
  // Prisma stores sections as sectionsJson; firebase stores as sections array
  return page.sectionsJson ?? page.sections ?? [];
}

// ─── Page component ────────────────────────────────────────────────────────────

export default async function PublicPage({ params }) {
  const { slug } = params;

  // Firebase mode: delegate entirely to the client component for onSnapshot.
  // generateMetadata above still runs server-side for SEO.
  if (MODE === 'firebase') {
    const { default: FirebasePageClient } = await import('./FirebasePageClient');
    return <FirebasePageClient slug={slug} />;
  }

  // Server mode: ISR Prisma query
  const page = await fetchPageBySlug(slug);

  if (!page) {
    // Edge case: no published pages at all → Coming Soon
    const anyPublished = await hasAnyPublishedPage();
    if (!anyPublished) return <ComingSoonPage />;

    // Some pages exist but not this slug → 404
    notFound();
  }

  const sections = normalizeSections(page);

  return (
    <article>
      <SectionRenderer sections={sections} />
    </article>
  );
}