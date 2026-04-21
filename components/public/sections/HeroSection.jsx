export default function HeroSection({
  heading           = '',
  subheading        = '',
  backgroundImageUrl = '',
  ctaText           = '',
  ctaLink           = '',
}) {
  return (
    <div
      className="relative min-h-[70vh] flex items-center justify-center text-center overflow-hidden"
      style={
        backgroundImageUrl
          ? {
              backgroundImage:    `url(${backgroundImageUrl})`,
              backgroundSize:     'cover',
              backgroundPosition: 'center',
            }
          : { backgroundColor: 'var(--color-brand, #3B82F6)' }
      }
    >
      {/* Dark overlay for legibility when a background image is set */}
      {backgroundImageUrl && (
        <div className="absolute inset-0 bg-black/50" aria-hidden="true" />
      )}

      <div className="relative z-10 max-w-3xl mx-auto px-6 py-20">
        {heading && (
          <h1 className="text-4xl sm:text-5xl md:text-6xl font-extrabold text-white leading-tight mb-4 drop-shadow-sm">
            {heading}
          </h1>
        )}

        {subheading && (
          <p className="text-lg sm:text-xl text-white/85 max-w-xl mx-auto mb-8 leading-relaxed">
            {subheading}
          </p>
        )}

        {ctaText && ctaLink && (
          <a
            href={ctaLink}
            className="inline-block px-8 py-4 rounded-xl bg-white text-gray-900 font-bold
                       text-base hover:bg-gray-100 active:scale-95 transition-all shadow-lg"
          >
            {ctaText}
          </a>
        )}
      </div>
    </div>
  );
}