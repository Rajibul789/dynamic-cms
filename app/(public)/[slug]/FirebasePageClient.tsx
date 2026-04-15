"use client";

import { useEffect, useRef, useState } from "react";
import {
  collection,
  query,
  where,
  limit,
  onSnapshot,
} from "firebase/firestore";
import { SectionRenderer } from "@/components/public/SectionRenderer";
import type { Page, Section, SiteSettings } from "@/types";

interface FirebasePageClientProps {
  initialPage: Page;
  settings: SiteSettings;
}

export function FirebasePageClient({
  initialPage,
  settings,
}: FirebasePageClientProps) {
  const [page, setPage] = useState<Page>(initialPage);
  const [isUnpublished, setIsUnpublished] = useState(false);

  // Use a ref to track whether this is the first snapshot emission.
  // The first emission re-delivers the data already loaded server-side —
  // we skip the state update for it to avoid a redundant re-render.
  const isFirstEmission = useRef(true);

  useEffect(() => {
    // Lazily import the client Firestore SDK to keep it out of the SSR bundle.
    let unsubscribe: (() => void) | null = null;

    (async () => {
      const { firestore, COLLECTIONS } = await import(
        "@/lib/firebase/config"
      );

      const q = query(
        collection(firestore, COLLECTIONS.PAGES),
        where("slug", "==", initialPage.slug),
        where("isPublished", "==", true),
        where("deletedAt", "==", null),
        limit(1)
      );

      unsubscribe = onSnapshot(
        q,
        (snap) => {
          // Skip the very first emission — it mirrors what the server already rendered.
          if (isFirstEmission.current) {
            isFirstEmission.current = false;
            return;
          }

          if (snap.empty) {
            // Page was unpublished or deleted while user was viewing it.
            setIsUnpublished(true);
            return;
          }

          const doc = snap.docs[0]!;
          const d = doc.data();

          setIsUnpublished(false);
          setPage({
            id: doc.id,
            slug: d["slug"] as string,
            title: d["title"] as string,
            metaDescription: (d["metaDescription"] as string) ?? "",
            sections: (d["sections"] as Section[]) ?? [],
            isPublished: true,
            createdAt: d["createdAt"] as string,
            updatedAt: d["updatedAt"] as string,
            deletedAt: null,
          });
        },
        (error) => {
          // Non-fatal — keep showing the last-known page content.
          console.error(
            "[FirebasePageClient] Firestore subscription error:",
            error
          );
        }
      );
    })();

    return () => {
      unsubscribe?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPage.slug]);
  // ^ initialPage.slug is stable for the lifetime of this component.
  //   initialPage itself is excluded to prevent re-subscribing when
  //   a parent re-renders with a new object reference for the same slug.

  if (isUnpublished) {
    return (
      <div className="min-h-[50vh] flex items-center justify-center px-6">
        <div className="text-center max-w-md">
          <div className="text-4xl mb-4" aria-hidden="true">
            🔒
          </div>
          <h2 className="text-xl font-semibold text-surface-900 mb-2">
            Page Unavailable
          </h2>
          <p className="text-surface-500 text-sm">
            This page has been unpublished. Check back later.
          </p>
        </div>
      </div>
    );
  }

  return <SectionRenderer sections={page.sections} settings={settings} />;
}
