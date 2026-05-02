'use client';

import React           from 'react';
import Link            from 'next/link';
import { formatPrice, calculateDistancePricing } from '@/lib/location';
import { VerifiedIcon } from '@/components/icons';

// Internal: formatDistance helper (also exported from lib/location)
function formatDistance(km) {
  if (!isFinite(km) || km === Infinity) return null;
  if (km < 0.1)  return 'Nearby';
  if (km < 1)    return `${Math.round(km * 1000)} m`;
  if (km < 10)   return `${km.toFixed(1)} km`;
  return `${Math.round(km)} km`;
}

function StarRating({ rating = 0 }) {
  return (
    <div className="flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((s) => (
        <svg
          key={s}
          className={`w-3.5 h-3.5 ${s <= Math.round(rating) ? 'text-amber-400' : 'text-gray-200'}`}
          fill="currentColor" viewBox="0 0 20 20"
        >
          <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
        </svg>
      ))}
    </div>
  );
}

// ── Compact row card (used in customer dashboard) ─────────────────────────────
function CompactWorkerCard({ worker, onBook }) {
  const hasDistance = isFinite(worker.distance) && worker.distance !== Infinity;

  return (
    <Link
      href={`/worker/${worker.id}`}
      className="group bg-white rounded-2xl border border-gray-100 shadow-sm p-4
                 flex items-center gap-4 hover:shadow-md hover:-translate-y-0.5
                 transition-all duration-200"
    >
      {/* Avatar — no blue gradient, plain background */}
      <div className="w-12 h-12 rounded-xl overflow-hidden bg-gray-100 shrink-0">
        {worker.profileImageUrl ? (
          <img
            src={worker.profileImageUrl}
            alt={worker.name}
            className="w-full h-full object-cover"
            onError={(e) => { e.target.style.display = 'none'; }}
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center bg-blue-50
                          text-blue-600 text-xl font-bold">
            {(worker.name || 'W')[0].toUpperCase()}
          </div>
        )}
      </div>

      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5">
          <p className="font-semibold text-gray-900 text-sm truncate">{worker.name}</p>
          {worker.isVerified && (
            <VerifiedIcon className="w-3.5 h-3.5 text-blue-500 shrink-0" />
          )}
        </div>
        <p className="text-gray-400 text-xs truncate">{worker.categoryName}</p>
        <StarRating rating={worker.rating} />
      </div>

      <div className="text-right shrink-0">
        {hasDistance && (
          <p className="text-xs font-medium text-blue-600">
            {formatDistance(worker.distance)}
          </p>
        )}
        {worker.pricePerHour > 0 && (
          <p className="text-xs text-gray-500 mt-0.5">
            from {formatPrice(worker.pricePerHour)}
          </p>
        )}
      </div>
    </Link>
  );
}

// ── Full card (used in services page) ─────────────────────────────────────────
function FullWorkerCard({ worker, onBook }) {
  const hasDistance = isFinite(worker.distance) && worker.distance !== Infinity;

  const { finalPrice, surchargePercent } =
    hasDistance && worker.pricePerHour
      ? calculateDistancePricing(worker.distance, worker.pricePerHour)
      : { finalPrice: worker.pricePerHour ?? 0, surchargePercent: 0 };

  return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden
                    hover:shadow-lg hover:-translate-y-1 transition-all duration-200 group">

      {/* Card header — NO gradient, clean white with avatar */}
      <div className="p-5 flex items-start gap-4">
        {/* Avatar */}
        <div className="w-16 h-16 rounded-2xl overflow-hidden bg-gray-100 shrink-0 border
                        border-gray-200">
          {worker.profileImageUrl ? (
            <img
              src={worker.profileImageUrl}
              alt={worker.name}
              className="w-full h-full object-cover"
              onError={(e) => { e.target.style.display = 'none'; }}
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-blue-50
                            text-blue-600 text-2xl font-bold">
              {(worker.name || 'W')[0].toUpperCase()}
            </div>
          )}
        </div>

        {/* Info */}
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <Link
                  href={`/worker/${worker.id}`}
                  className="font-bold text-gray-900 text-base truncate hover:text-blue-600
                             transition-colors"
                >
                  {worker.name}
                </Link>
                {worker.isVerified && (
                  <VerifiedIcon className="w-4 h-4 text-blue-500 shrink-0" />
                )}
              </div>
              <p className="text-gray-500 text-sm">{worker.categoryName}</p>
            </div>
            {hasDistance && (
              <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-600 text-xs
                               font-semibold shrink-0">
                {formatDistance(worker.distance)}
              </span>
            )}
          </div>

          {/* Rating */}
          <div className="flex items-center gap-1.5 mt-1.5">
            <StarRating rating={worker.rating ?? 0} />
            <span className="text-gray-700 font-semibold text-xs">
              {(worker.rating ?? 0).toFixed(1)}
            </span>
            <span className="text-gray-400 text-xs">
              ({worker.reviewCount ?? 0})
            </span>
          </div>
        </div>
      </div>

      {/* Bio */}
      {worker.bio && (
        <div className="px-5 pb-3">
          <p className="text-gray-500 text-sm leading-relaxed line-clamp-2">{worker.bio}</p>
        </div>
      )}

      {/* Skills */}
      {worker.skills?.length > 0 && (
        <div className="px-5 pb-3 flex flex-wrap gap-1.5">
          {worker.skills.slice(0, 3).map((skill) => (
            <span key={skill}
                  className="px-2 py-0.5 rounded-lg bg-gray-100 text-gray-600 text-xs font-medium">
              {skill}
            </span>
          ))}
          {worker.skills.length > 3 && (
            <span className="px-2 py-0.5 rounded-lg bg-gray-100 text-gray-400 text-xs">
              +{worker.skills.length - 3}
            </span>
          )}
        </div>
      )}

      {/* Price + Actions */}
      <div className="px-5 py-4 border-t border-gray-100 flex items-center justify-between gap-3">
        <div>
          {worker.pricePerHour > 0 ? (
            <>
              <p className="font-bold text-gray-900">
                Starting from{' '}
                <span className="text-blue-600">{formatPrice(finalPrice)}</span>
              </p>
              {surchargePercent > 0 && (
                <p className="text-xs text-amber-600">
                  +{surchargePercent}% travel
                </p>
              )}
              <p className="text-xs text-gray-400">
                Price may vary based on work
              </p>
            </>
          ) : (
            <p className="text-sm text-gray-400">Price on request</p>
          )}
        </div>

        <div className="flex gap-2 shrink-0">
          <Link
            href={`/worker/${worker.id}`}
            className="px-3 py-2 rounded-xl border border-gray-200 text-gray-600
                       text-sm font-medium hover:border-gray-300 transition-colors"
          >
            View
          </Link>
          <button
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onBook?.(worker);
            }}
            className="px-4 py-2 rounded-xl text-white text-sm font-semibold
                       bg-blue-600 hover:bg-blue-700 transition-colors"
          >
            Book
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Export with React.memo ────────────────────────────────────────────────────
function WorkerCard({ worker, compact = false, onBook }) {
  if (compact) return <CompactWorkerCard worker={worker} onBook={onBook} />;
  return <FullWorkerCard worker={worker} onBook={onBook} />;
}

export default React.memo(WorkerCard, (prev, next) =>
  prev.worker.id       === next.worker.id       &&
  prev.worker.isAvailable === next.worker.isAvailable &&
  prev.worker.rating   === next.worker.rating   &&
  prev.worker.distance === next.worker.distance &&
  prev.compact         === next.compact,
);