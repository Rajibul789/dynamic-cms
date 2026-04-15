import type { HeroSection } from "@/types";
import Link from "next/link";

interface HeroSectionProps {
  section: HeroSection;
  primaryColor: string;
}

export function HeroSection({ section, primaryColor }: HeroSectionProps) {
  const hasImage = Boolean(section.backgroundImageUrl);
  const hasCta = Boolean(section.ctaText && section.ctaLink);

  return (
    <section
      className="relative min-h-[60vh] flex items-center justify-center overflow-hidden"
      style={
        hasImage
          ? {
              backgroundImage: `url(${section.backgroundImageUrl})`,
              backgroundSize: "cover",
              backgroundPosition: "center",
            }
          : {
              background: `linear-gradient(135deg, ${primaryColor}dd 0%, ${primaryColor}88 100%)`,
            }
      }
    >
      {/* Dark overlay for image backgrounds */}
      {hasImage && (
        <div className="absolute inset-0 bg-black/50" aria-hidden="true" />
      )}

      {/* Content */}
      <div className="relative z-10 max-w-4xl mx-auto px-6 py-20 text-center">
        {section.heading && (
          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold text-white leading-tight text-balance">
            {section.heading}
          </h1>
        )}

        {section.subheading && (
          <p className="mt-6 text-lg sm:text-xl text-white/85 max-w-2xl mx-auto leading-relaxed">
            {section.subheading}
          </p>
        )}

        {hasCta && (
          <div className="mt-10">
            <Link
              href={section.ctaLink}
              className="inline-flex items-center gap-2 rounded-xl px-8 py-4 text-base font-semibold bg-white text-surface-900 hover:bg-white/90 transition-colors shadow-elevated"
              style={{
                boxShadow: `0 4px 24px ${primaryColor}66`,
              }}
            >
              {section.ctaText}
              <span aria-hidden="true">→</span>
            </Link>
          </div>
        )}
      </div>
    </section>
  );
}
