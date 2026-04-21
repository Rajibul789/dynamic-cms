export default function GallerySection({ images = [] }) {
  if (!images.length) return null;

  return (
    <div className="px-6 py-16 sm:py-20 max-w-6xl mx-auto">
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
        {images.map((img, i) => (
          <figure key={i} className="group overflow-hidden rounded-2xl bg-gray-100">
            <div className="aspect-[4/3] overflow-hidden">
              <img
                src={img.url}
                alt={img.caption || `Gallery image ${i + 1}`}
                loading="lazy"
                className="w-full h-full object-cover transition-transform duration-300
                           group-hover:scale-105"
              />
            </div>
            {img.caption && (
              <figcaption className="px-3 py-2 text-sm text-gray-500 text-center">
                {img.caption}
              </figcaption>
            )}
          </figure>
        ))}
      </div>
    </div>
  );
}