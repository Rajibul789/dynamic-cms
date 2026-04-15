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

  // We track whether this is the first snapshot emission to avoid a full
  // re-render when the snapshot merely confirms what the server already rendered.
  // But we CANNOT simply skip the first emission unconditionally:
  //
  // Bug scenario (original code):
  //   1. Server renders the page at T=0 with updatedAt="2024-01-01T10:00:00Z"
  //   2. Admin saves a change at T=1, Firestore updatedAt becomes "2024-01-01T10:00:01Z"
  //   3. Client attaches the listener at T=2; Firestore fires the snapshot immediately
  //   4. Original code: isFirstEmission=true → skip → user sees the T=0 stale content
  //      forever (until the admin makes ANOTHER change at T=3+)
  //
  // Fix: on the first emission, compare the snapshot's updatedAt against the
  // initialPage.updatedAt that the server rendered:
  //   - Snapshot is EMPTY → page was unpublished after SSR → show "Unavailable"
  //   - Snapshot updatedAt <= initialPage.updatedAt → same or older → skip (no re-render)
  //   - Snapshot updatedAt >  initialPage.updatedAt → fresher → apply the update
  //
  // Subsequent emissions (isFirstEmission=false) are always applied as before.

  const isFirstEmission = useRef(true);

  useEffect(() => {
    let unsubscribe: (() => void) | null = null;

    (async () => {
      const { firestore, COLLECTIONS } = await import("@/lib/firebase/config");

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
          if (isFirstEmission.current) {
            isFirstEmission.current = false;

            // Case A: Page was unpublished between SSR and listener attachment.
            // The query filters isPublished==true, so an empty snapshot means the
            // page is no longer live. Show "Unavailable" immediately.
            if (snap.empty) {
              setIsUnpublished(true);
              return;
            }

            // Case B: Snapshot has data — check if it is actually fresher than
            // what the server already rendered. If it isn't, skip the re-render.
            const snapshotUpdatedAt = snap.docs[0]!.data()[
              "updatedAt"
            ] as string | undefined;

            const snapshotIsStale =
              !snapshotUpdatedAt ||
              snapshotUpdatedAt <= initialPage.updatedAt;

            if (snapshotIsStale) {
              // Snapshot mirrors the SSR data — no state update needed.
              return;
            }

            // Case C: Snapshot is genuinely newer (page was saved after SSR).
            // Fall through to the state-update block below.
          }

          // ── Subsequent emissions (and Case C from first emission) ──────────

          if (snap.empty) {
            // Page was unpublished or deleted while the user was viewing it.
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
          // Non-fatal — the last successfully received page content remains visible.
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
  // ^ initialPage.slug is the stable identity for this component's lifetime.
  //   initialPage itself is intentionally excluded: including it would cause the
  //   effect to re-run (and re-subscribe) on every ISR revalidation that creates
  //   a new object reference for the same slug, which would cause the "first
  //   emission skip" logic to reset and mis-skip a real update.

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
