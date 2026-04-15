import type { ContactSection } from "@/types";

interface ContactSectionProps {
  section: ContactSection;
  primaryColor: string;
}

export function ContactSection({
  section,
  primaryColor,
}: ContactSectionProps) {
  const items = [
    {
      icon: "✉️",
      label: "Email",
      value: section.email,
      href: section.email ? `mailto:${section.email}` : undefined,
    },
    {
      icon: "📞",
      label: "Phone",
      value: section.phone,
      href: section.phone
        ? `tel:${section.phone.replace(/\s/g, "")}`
        : undefined,
    },
    {
      icon: "📍",
      label: "Address",
      value: section.address,
      href: undefined,
    },
  ].filter((item) => Boolean(item.value));

  if (items.length === 0) return null;

  return (
    <section className="py-16 px-6 bg-surface-50">
      <div className="max-w-4xl mx-auto">
        <h2 className="text-3xl font-bold text-surface-900 text-center mb-12">
          Get in Touch
        </h2>

        <div
          className={`grid gap-6 ${
            items.length === 1
              ? "grid-cols-1 max-w-sm mx-auto"
              : items.length === 2
              ? "grid-cols-1 sm:grid-cols-2"
              : "grid-cols-1 sm:grid-cols-3"
          }`}
        >
          {items.map(({ icon, label, value, href }) => (
            <div
              key={label}
              className="bg-white rounded-2xl p-6 shadow-card text-center"
            >
              <div
                className="inline-flex items-center justify-center w-14 h-14 rounded-2xl text-2xl mb-4"
                style={{ backgroundColor: `${primaryColor}18` }}
                aria-hidden="true"
              >
                {icon}
              </div>
              <p className="text-sm font-medium text-surface-500 uppercase tracking-wide mb-2">
                {label}
              </p>
              {href ? (
                
                  href={href}
                  className="text-surface-800 font-medium hover:underline break-words"
                  style={{ color: primaryColor }}
                >
                  {value}
                </a>
              ) : (
                <p className="text-surface-800 font-medium whitespace-pre-line">
                  {value}
                </p>
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
