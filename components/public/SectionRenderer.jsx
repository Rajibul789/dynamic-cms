import HeroSection    from './sections/HeroSection';
import TextSection    from './sections/TextSection';
import GallerySection from './sections/GallerySection';
import ContactSection from './sections/ContactSection';
import CustomSection  from './sections/CustomSection';

const SECTION_MAP = {
  hero:    HeroSection,
  text:    TextSection,
  gallery: GallerySection,
  contact: ContactSection,
  custom:  CustomSection,
};

/**
 * Renders an ordered array of page sections.
 * @param {{ sections: Array }} props
 */
export default function SectionRenderer({ sections = [] }) {
  if (!sections.length) {
    return (
      <div className="flex items-center justify-center min-h-[40vh] text-gray-400 text-lg">
        This page has no content yet.
      </div>
    );
  }

  return (
    <>
      {sections.map((section, idx) => {
        const Component = SECTION_MAP[section.type];

        if (!Component) {
          // Unknown section type — skip silently in production, warn in dev
          if (process.env.NODE_ENV === 'development') {
            console.warn(`[SectionRenderer] Unknown section type: "${section.type}"`);
          }
          return null;
        }

        return (
          <section key={section.id ?? idx} aria-label={`${section.type} section`}>
            <Component {...section} />
          </section>
        );
      })}
    </>
  );
}