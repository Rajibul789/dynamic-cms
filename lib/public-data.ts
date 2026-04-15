// React's cache() memoizes a function's result for the duration of a single
// server render pass (one HTTP request). This means calling getPublicPage("home")
// from both generateMetadata() and the page component in the same request returns
// the cached result from the first call, making only ONE database query total.
//
// React cache() is available in React 18.3+ (bundled with Next.js 14).
// It is ONLY effective in Server Components — it has no effect in Client Components.
import { cache } from "react";
import type { Page, Section, SiteSettings } from "@/types";

// ── Defaults ──────────────────────────────────────────────────────────────────

export const DEFAULT_SETTINGS: SiteSettings = {
  siteName: "My Website",
  logoUrl: "",
  primaryColor: "#3B82F6",
  socialLinks: { facebook: "", twitter: "", instagram: "" },
  contactEmail: "",
  footerText: "",
  updatedAt: new Date().toISOString(),
};

const mode = process.env.NEXT_PUBLIC_BACKEND_MODE ?? "firebase";

// ── Public API (all wrapped with cache()) ─────────────────────────────────────

/**
 * Fetches a single published page by slug.
 * Returns null if the page does not exist, is unpublished, or is soft-deleted.
 *
 * Wrapped with cache(): both generateMetadata and the page component call this
 * function — cache() ensures only one database round-trip per request.
 */
export const getPublicPage = cache(
  async (slug: string): Promise<Page | null> => {
    try {
      return mode === "server"
        ? await getPageFromPrisma(slug)
        : await getPageFromFirestore(slug);
    } catch {
      return null;
    }
  }
);

/**
 * Returns slugs of all published, non-deleted pages.
 * Used by generateStaticParams for pre-rendering at build time (server mode).
 *
 * Wrapped with cache(): safe to call from multiple places in the same build pass.
 */
export const getPublishedSlugs = cache(async (): Promise<string[]> => {
  try {
    return mode === "server"
      ? await getSlugsFromPrisma()
      : await getSlugsFromFirestore();
  } catch {
    return [];
  }
});

/**
 * Returns site settings with safe defaults when not yet configured.
 *
 * Wrapped with cache(): called by both the public layout and individual page
 * components. cache() means the layout and any child page that also needs
 * settings share one DB read per request.
 */
export const getPublicSettings = cache(async (): Promise<SiteSettings> => {
  try {
    return mode === "server"
      ? await getSettingsFromPrisma()
      : await getSettingsFromFirestore();
  } catch {
    return DEFAULT_SETTINGS;
  }
});

/**
 * Returns true if at least one page is published.
 * Used to distinguish "Coming Soon" (no content yet) from a genuine 404.
 *
 * Wrapped with cache(): only called once per request in the not-found path.
 */
export const hasAnyPublishedPages = cache(async (): Promise<boolean> => {
  try {
    if (mode === "server") {
      const { prisma } = await import("@/lib/prisma/client");
      const count = await prisma.page.count({
        where: { isPublished: true, deletedAt: null },
      });
      return count > 0;
    }
    const { getAdminFirestore, COLLECTIONS } = await import(
      "@/lib/firebase/config"
    );
    const db = await getAdminFirestore();
    const snap = await db
      .collection(COLLECTIONS.PAGES)
      .where("isPublished", "==", true)
      .where("deletedAt", "==", null)
      .limit(1)
      .get();
    return !snap.empty;
  } catch {
    return false;
  }
});

// ── Server mode (Prisma) ──────────────────────────────────────────────────────

async function getPageFromPrisma(slug: string): Promise<Page | null> {
  const { prisma } = await import("@/lib/prisma/client");
  const page = await prisma.page.findFirst({
    where: { slug, isPublished: true, deletedAt: null },
  });
  if (!page) return null;
  return {
    id: page.id,
    slug: page.slug,
    title: page.title,
    metaDescription: page.metaDescription,
    sections: (page.sectionsJson as Section[]) ?? [],
    isPublished: true,
    createdAt: page.createdAt.toISOString(),
    updatedAt: page.updatedAt.toISOString(),
    deletedAt: null,
  };
}

async function getSlugsFromPrisma(): Promise<string[]> {
  const { prisma } = await import("@/lib/prisma/client");
  const pages = await prisma.page.findMany({
    where: { isPublished: true, deletedAt: null },
    select: { slug: true },
  });
  return pages.map((p) => p.slug);
}

async function getSettingsFromPrisma(): Promise<SiteSettings> {
  const { prisma } = await import("@/lib/prisma/client");
  const s = await prisma.settings.findUnique({ where: { id: 1 } });
  if (!s) return DEFAULT_SETTINGS;
  const social =
    (s.socialLinksJson as {
      facebook?: string;
      twitter?: string;
      instagram?: string;
    }) ?? {};
  return {
    siteName: s.siteName,
    logoUrl: s.logoUrl,
    primaryColor: s.primaryColor,
    socialLinks: {
      facebook: social.facebook ?? "",
      twitter: social.twitter ?? "",
      instagram: social.instagram ?? "",
    },
    contactEmail: s.contactEmail,
    footerText: s.footerText,
    updatedAt: s.updatedAt.toISOString(),
  };
}

// ── Firebase mode (Admin SDK — server-side only) ───────────────────────────────

async function getPageFromFirestore(slug: string): Promise<Page | null> {
  const { getAdminFirestore, COLLECTIONS } = await import(
    "@/lib/firebase/config"
  );
  const db = await getAdminFirestore();
  const snap = await db
    .collection(COLLECTIONS.PAGES)
    .where("slug", "==", slug)
    .where("isPublished", "==", true)
    .where("deletedAt", "==", null)
    .limit(1)
    .get();

  if (snap.empty) return null;
  const doc = snap.docs[0]!;
  const d = doc.data();
  return {
    id: doc.id,
    slug: d["slug"] as string,
    title: d["title"] as string,
    metaDescription: (d["metaDescription"] as string) ?? "",
    sections: (d["sections"] as Section[]) ?? [],
    isPublished: true,
    createdAt: d["createdAt"] as string,
    updatedAt: d["updatedAt"] as string,
    deletedAt: null,
  };
}

async function getSlugsFromFirestore(): Promise<string[]> {
  const { getAdminFirestore, COLLECTIONS } = await import(
    "@/lib/firebase/config"
  );
  const db = await getAdminFirestore();
  const snap = await db
    .collection(COLLECTIONS.PAGES)
    .where("isPublished", "==", true)
    .where("deletedAt", "==", null)
    .get();
  return snap.docs.map((d) => d.data()["slug"] as string);
}

async function getSettingsFromFirestore(): Promise<SiteSettings> {
  const { getAdminFirestore, COLLECTIONS } = await import(
    "@/lib/firebase/config"
  );
  const db = await getAdminFirestore();
  const doc = await db.collection(COLLECTIONS.SETTINGS).doc("global").get();
  if (!doc.exists) return DEFAULT_SETTINGS;
  const d = doc.data()!;
  const social =
    (d["socialLinks"] as {
      facebook?: string;
      twitter?: string;
      instagram?: string;
    }) ?? {};
  return {
    siteName: (d["siteName"] as string) ?? DEFAULT_SETTINGS.siteName,
    logoUrl: (d["logoUrl"] as string) ?? "",
    primaryColor:
      (d["primaryColor"] as string) ?? DEFAULT_SETTINGS.primaryColor,
    socialLinks: {
      facebook: social.facebook ?? "",
      twitter: social.twitter ?? "",
      instagram: social.instagram ?? "",
    },
    contactEmail: (d["contactEmail"] as string) ?? "",
    footerText: (d["footerText"] as string) ?? "",
    updatedAt: (d["updatedAt"] as string) ?? new Date().toISOString(),
  };
}
