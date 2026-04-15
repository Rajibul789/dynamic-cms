import Link from "next/link";

export default function NotFound() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-surface-50 px-6">
      <div className="text-center max-w-md">
        {/* Large 404 */}
        <p className="text-8xl font-bold text-surface-200 leading-none select-none">
          404
        </p>

        <h1 className="mt-4 text-2xl font-bold text-surface-900">
          Page not found
        </h1>

        <p className="mt-3 text-surface-500 leading-relaxed">
          The page you're looking for doesn't exist or may have been moved.
        </p>

        <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
          <Link
            href="/home"
            className="btn-primary px-6 py-3 text-sm font-medium inline-flex items-center gap-2"
          >
            <span aria-hidden="true">←</span>
            Back to Home
          </Link>
        </div>

        {/* Subtle decoration */}
        <div
          className="mt-12 mx-auto w-16 h-1 rounded-full bg-surface-200"
          aria-hidden="true"
        />
      </div>
    </div>
  );
}
