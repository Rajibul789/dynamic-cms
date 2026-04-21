export default function TextSection({ heading = '', body = '' }) {
  return (
    <div className="max-w-3xl mx-auto px-6 py-16 sm:py-20">
      {heading && (
        <h2 className="text-3xl sm:text-4xl font-bold text-gray-900 mb-6 leading-tight">
          {heading}
        </h2>
      )}
      {body && (
        <div className="prose prose-gray max-w-none">
          {body.split('\n').map((paragraph, i) =>
            paragraph.trim() ? (
              <p key={i} className="text-gray-600 leading-relaxed text-lg mb-4 last:mb-0">
                {paragraph}
              </p>
            ) : (
              <br key={i} />
            ),
          )}
        </div>
      )}
    </div>
  );
}