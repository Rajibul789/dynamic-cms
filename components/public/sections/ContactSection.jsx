export default function ContactSection({ email = '', phone = '', address = '' }) {
  const hasContent = email || phone || address;

  if (!hasContent) return null;

  return (
    <div className="px-6 py-16 sm:py-20 bg-gray-50">
      <div className="max-w-2xl mx-auto">
        <h2 className="text-3xl font-bold text-gray-900 mb-8 text-center">Contact Us</h2>

        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm divide-y divide-gray-100">
          {email && (
            <a
              href={`mailto:${email}`}
              className="flex items-center gap-4 px-6 py-5 hover:bg-gray-50 transition-colors group"
            >
              <span
                className="w-10 h-10 rounded-xl flex items-center justify-center text-white text-base shrink-0"
                style={{ backgroundColor: 'var(--color-brand, #3B82F6)' }}
                aria-hidden="true"
              >
                ✉
              </span>
              <div>
                <p className="text-xs font-medium text-gray-400 uppercase tracking-wider mb-0.5">Email</p>
                <p className="text-gray-900 font-medium group-hover:underline">{email}</p>
              </div>
            </a>
          )}

          {phone && (
            <a
              href={`tel:${phone}`}
              className="flex items-center gap-4 px-6 py-5 hover:bg-gray-50 transition-colors group"
            >
              <span
                className="w-10 h-10 rounded-xl flex items-center justify-center text-white text-base shrink-0"
                style={{ backgroundColor: 'var(--color-brand, #3B82F6)' }}
                aria-hidden="true"
              >
                📞
              </span>
              <div>
                <p className="text-xs font-medium text-gray-400 uppercase tracking-wider mb-0.5">Phone</p>
                <p className="text-gray-900 font-medium group-hover:underline">{phone}</p>
              </div>
            </a>
          )}

          {address && (
            <div className="flex items-start gap-4 px-6 py-5">
              <span
                className="w-10 h-10 rounded-xl flex items-center justify-center text-white text-base shrink-0 mt-0.5"
                style={{ backgroundColor: 'var(--color-brand, #3B82F6)' }}
                aria-hidden="true"
              >
                📍
              </span>
              <div>
                <p className="text-xs font-medium text-gray-400 uppercase tracking-wider mb-0.5">Address</p>
                <p className="text-gray-900 font-medium whitespace-pre-line">{address}</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}