"use client";

import { useState } from "react";
import Image from "next/image";
import type { GallerySection } from "@/types";

interface GallerySectionProps {
  section: GallerySection;
}

export function GallerySection({ section }: GallerySectionProps) {
  const [lightbox, setLightbox] = useState<string | null>(null);

  if (!section.images || section.images.length === 0) return null;

  return (
    <section className="py-16 px-6">
      <div className="max-w-6xl mx-auto">
        <div
          className={`grid gap-4 ${
            section.images.length === 1
              ? "grid-cols-1 max-w-2xl mx-auto"
              : section.images.length === 2
              ? "grid-cols-1 sm:grid-cols-2"
              : section.images.length === 3
              ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3"
              : "grid-cols-2 sm:grid-cols-3 lg:grid-cols-4"
          }`}
        >
          {section.images.map((image, i) => (
            <figure
              key={i}
              className="group overflow-hidden rounded-xl bg-surface-100 cursor-pointer"
              onClick={() => setLightbox(image.url)}
            >
              <div className="relative aspect-square overflow-hidden">
                <Image
                  src={image.url}
                  alt={image.caption || `Gallery image ${i + 1}`}
                  fill
                  className="object-cover transition-transform duration-500 group-hover:scale-105"
                  sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
                />
                <div className="absolute inset-0 bg-black/0 group-hover:bg-black/10 transition-colors duration-300" />
              </div>
              {image.caption && (
                <figcaption className="px-3 py-2 text-sm text-surface-500 text-center">
                  {image.caption}
                </figcaption>
              )}
            </figure>
          ))}
        </div>
      </div>

      {/* Lightbox */}
      {lightbox && (
        <div
          className="fixed inset-0 z-100 flex items-center justify-center bg-black/90 p-4"
          onClick={() => setLightbox(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Image preview"
        >
          <button
            className="absolute top-4 right-4 text-white/70 hover:text-white text-4xl leading-none"
            onClick={() => setLightbox(null)}
            aria-label="Close preview"
          >
            ×
          </button>
          <div
            className="relative max-w-5xl max-h-[90vh] w-full h-full"
            onClick={(e) => e.stopPropagation()}
          >
            <Image
              src={lightbox}
              alt="Enlarged preview"
              fill
              className="object-contain"
              sizes="100vw"
            />
          </div>
        </div>
      )}
    </section>
  );
}
