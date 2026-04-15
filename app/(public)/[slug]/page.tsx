import { notFound } from "next/navigation";
import type { Metadata } from "next";
import {
  getPublicPage,
  getPublicSettings,
  getPublishedSlugs,
  hasAnyPublishedPages,
  DEFAULT_SETTINGS,
} from "@/lib/public-data";
import { SectionRenderer } from "@/components/public/SectionRenderer";
import { FirebasePageClient } from "./FirebasePageClient";
import { ComingSoon } from "@/components/public/ComingSoon";

// ── ISR: Revalidate every 60 seconds in server mode ───────────────────────────
// In Firebase mode, real-time updates are handled client-side by FirebasePageClient.
// The 60-second revalidation still applies but only affects the initial SSR shell.
export const revalidate = 60;

// ── Pre-render known slugs at build time (server mode only) ───────────────────
export async function generateStaticParams() {
  if (process.env.NEXT_PUBLIC_BACKEND_MODE !== "server") return [];
  const slugs = await getPublishedSlugs();
  return slugs.map((slug) => ({ slug }));
}

// ── SEO metadata ─────────────────────────────────────────────────────────────

type Props = { params: { slug: string } };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const [page, settings] = await Promise.all([
    getPublicPage(params.slug),
    getPublicSettings(),
  ]);

  if (!page) {
    return {
      title: `Page Not Found | ${settings.siteName}`,
      robots: { index: false, follow: false },
    };
  }

  return {
    title: `${page.title} | ${settings.siteName}`,
    description: page.metaDescription || undefined,
    openGraph: {
      title: page.title,
      description: page.metaDescription || undefined,
      siteName: settings.siteName,
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title: page.title,
      description: page.metaDescription || undefined,
    },
  };
}

// ── Page component ────────────────────────────────────────────────────────────

export default async function PublicPage({ params }: Props) {
  const { slug } = params;

  const [page, settings] = await Promise.all([
    getPublicPage(slug),
    getPublicSettings(),
  ]);

  // No page found — determine whether to show "Coming Soon" or a true 404.
  if (!page) {
    // "Coming Soon" edge case: if NO pages are published yet, show the
    // Coming Soon component instead of a 404. This prevents a confusing
    // "not found" on a freshly created site where no content is published.
    const hasContent = await hasAnyPublishedPages();
    if (!hasContent) {
      return (
        <ComingSoon
          siteName={settings.siteName}
          primaryColor={settings.primaryColor}
        />
      );
    }
    // Some pages exist but this slug is not among them — genuine 404.
    notFound();
  }

  const mode = process.env.NEXT_PUBLIC_BACKEND_MODE ?? "firebase";

  // Firebase mode: pass initial data to the client component which attaches
  // an onSnapshot listener for real-time updates.
  if (mode === "firebase") {
    return (
      <FirebasePageClient initialPage={page} settings={settings} />
    );
  }

  // Server mode: pure server render. ISR handles revalidation;
  // on-demand revalidatePath is triggered by the admin API on every save.
  return <SectionRenderer sections={page.sections} settings={settings} />;
}
