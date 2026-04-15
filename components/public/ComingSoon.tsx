interface ComingSoonProps {
  siteName: string;
  primaryColor: string;
}

export function ComingSoon({ siteName, primaryColor }: ComingSoonProps) {
  return (
    <div className="min-h-[70vh] flex items-center justify-center px-6">
      <div className="text-center max-w-lg">
        <div
          className="inline-flex items-center justify-center w-20 h-20 rounded-3xl text-4xl mb-8 shadow-elevated"
          style={{ backgroundColor: `${primaryColor}18` }}
          aria-hidden="true"
        >
          🚀
        </div>

        <h1 className="text-4xl font-bold text-surface-900 mb-4">
          Coming Soon
        </h1>

        <p className="text-lg text-surface-500 leading-relaxed">
          <strong className="text-surface-700">{siteName}</strong> is under
          construction. Check back soon for something exciting!
        </p>

        <div className="mt-10 flex items-center justify-center gap-3">
          <div
            className="h-2 w-2 rounded-full animate-bounce"
            style={{ backgroundColor: primaryColor, animationDelay: "0ms" }}
          />
          <div
            className="h-2 w-2 rounded-full animate-bounce"
            style={{ backgroundColor: primaryColor, animationDelay: "150ms" }}
          />
          <div
            className="h-2 w-2 rounded-full animate-bounce"
            style={{ backgroundColor: primaryColor, animationDelay: "300ms" }}
          />
        </div>
      </div>
    </div>
  );
}
