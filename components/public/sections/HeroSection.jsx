export default function HeroSection({
  heading            = '',
  subheading         = '',
  backgroundImageUrl = '',
  ctaText            = '',
  ctaLink            = '',
}) {
  return (
    <div
      className="relative min-h-[85vh] flex items-center justify-center text-center overflow-hidden"
      style={
        backgroundImageUrl
          ? {
              backgroundImage:    `url(${backgroundImageUrl})`,
              backgroundSize:     'cover',
              backgroundPosition: 'center',
              backgroundAttachment: 'scroll',
            }
          : {}
      }
    >
      {/* Gradient background when no image */}
      {!backgroundImageUrl && (
        <div
          className="absolute inset-0"
          style={{
            background: `linear-gradient(135deg,
              var(--color-brand, #2563eb) 0%,
              color-mix(in srgb, var(--color-brand, #2563eb) 60%, #7c3aed) 100%
            )`,
          }}
        />
      )}

      {/* Dark overlay for image backgrounds */}
      {backgroundImageUrl && (
        <>
          <div className="absolute inset-0 bg-black/55" aria-hidden="true" />
          {/* Subtle gradient at bottom for legibility */}
          <div className="absolute inset-x-0 bottom-0 h-32
                          bg-gradient-to-t from-black/40 to-transparent" aria-hidden="true" />
        </>
      )}

      {/* Decorative blobs — only shown on gradient (no image) */}
      {!backgroundImageUrl && (
        <>
          <div className="absolute -top-32 -right-32 w-96 h-96 rounded-full
                          bg-white/5 blur-3xl pointer-events-none" aria-hidden="true" />
          <div className="absolute -bottom-32 -left-32 w-96 h-96 rounded-full
                          bg-white/5 blur-3xl pointer-events-none" aria-hidden="true" />
        </>
      )}

      {/* Content */}
      <div className="relative z-10 section-wrapper section-padding animate-fade-in-up">
        <div className="max-w-4xl mx-auto">

          {heading && (
            <h1 className="text-5xl sm:text-6xl md:text-7xl font-extrabold text-white
                           leading-[1.08] tracking-tight mb-6 text-balance drop-shadow-sm">
              {heading}
            </h1>
          )}

          {subheading && (
            <p className="text-lg sm:text-xl md:text-2xl text-white/80 max-w-2xl mx-auto
                          mb-10 leading-relaxed font-light">
              {subheading}
            </p>
          )}

          {ctaText && ctaLink && (
            <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
              <a
                href={ctaLink}
                className="inline-flex items-center gap-2 px-8 py-4 rounded-2xl
                           bg-white text-gray-900 font-bold text-base
                           hover:bg-gray-100 active:scale-95 transition-all duration-150
                           shadow-xl hover:shadow-2xl"
              >
                {ctaText}
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3" />
                </svg>
              </a>
            </div>
          )}
        </div>
      </div>

      {/* Bottom wave divider */}
      <div className="absolute bottom-0 inset-x-0 pointer-events-none" aria-hidden="true">
        <svg viewBox="0 0 1440 48" fill="none" xmlns="http://www.w3.org/2000/svg"
             className="w-full h-8 sm:h-12" preserveAspectRatio="none">
          <path d="M0 48L60 42C120 36 240 24 360 20C480 16 600 20 720 26C840 32 960 40 1080 40C1200 40 1320 32 1380 28L1440 24V48H0Z"
                fill="white"/>
        </svg>
      </div>
    </div>
  );
}