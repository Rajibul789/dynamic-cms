import type { Section, SiteSettings } from "@/types";
import { HeroSection } from "./sections/HeroSection";
import { TextSection } from "./sections/TextSection";
import { GallerySection } from "./sections/GallerySection";
import { ContactSection } from "./sections/ContactSection";
import { CustomSection } from "./sections/CustomSection";

interface SectionRendererProps {
  sections: Section[];
  settings: SiteSettings;
}

export function SectionRenderer({ sections, settings }: SectionRendererProps) {
  if (!sections || sections.length === 0) {
    return (
      <div className="flex items-center justify-center min-h-[40vh] text-surface-400">
        <p className="text-center text-sm">This page has no content yet.</p>
      </div>
    );
  }

  return (
    <div>
      {sections.map((section, index) => {
        // Each section gets a stable key. In Firebase mode the sections array
        // may change shape on real-time updates — using index as key is safe here
        // because React only needs to reconcile the list (no input state inside sections).
        const key = `${section.type}-${index}`;

        switch (section.type) {
          case "hero":
            return (
              <HeroSection
                key={key}
                section={section}
                primaryColor={settings.primaryColor}
              />
            );
          case "text":
            return <TextSection key={key} section={section} />;

          case "gallery":
            return <GallerySection key={key} section={section} />;

          case "contact":
            return (
              <ContactSection
                key={key}
                section={section}
                primaryColor={settings.primaryColor}
              />
            );

          case "custom":
            return <CustomSection key={key} section={section} />;

          default: {
            // TypeScript exhaustiveness check — this branch is unreachable
            // if all Section variants are handled above.
            const _exhaustive: never = section;
            console.error(
              "[SectionRenderer] Unknown section type:",
              (_exhaustive as Section).type
            );
            return null;
          }
        }
      })}
    </div>
  );
}
