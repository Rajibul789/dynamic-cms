import type { TextSection } from "@/types";

interface TextSectionProps {
  section: TextSection;
}

export function TextSection({ section }: TextSectionProps) {
  return (
    <section className="py-16 px-6">
      <div className="max-w-3xl mx-auto">
        {section.heading && (
          <h2 className="text-3xl sm:text-4xl font-bold text-surface-900 text-balance mb-6">
            {section.heading}
          </h2>
        )}
        {section.body && (
          <div className="prose prose-lg prose-surface max-w-none">
            {section.body.split("\n").map((paragraph, i) =>
              paragraph.trim() ? (
                <p
                  key={i}
                  className="text-surface-700 leading-relaxed text-lg mb-4 last:mb-0"
                >
                  {paragraph}
                </p>
              ) : (
                <br key={i} />
              )
            )}
          </div>
        )}
      </div>
    </section>
  );
}
