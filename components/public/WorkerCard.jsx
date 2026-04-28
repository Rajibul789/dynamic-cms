'use client';

import React           from 'react';
import { formatDistance, calculateDistancePricing } from '@/lib/location';

function StarRating({ rating, size = 'sm' }) {
  const cls = size === 'sm' ? 'w-3.5 h-3.5' : 'w-4 h-4';
  return (
    <div className="flex items-center gap-0.5">
      {[1,2,3,4,5].map((s) => (
        <svg
          key={s}
          className={`${cls} ${s <= Math.round(rating ?? 0) ? 'text-amber-400' : 'text-gray-200'}`}
          fill="currentColor" viewBox="0 0 20 20"
        >
          <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
        </svg>
      ))}
    </div>
  );
}

function WorkerCard({ worker, compact = false, onBook }) {
  const hasDistance = isFinite(worker.distance) && worker.distance !== Infinity;

  // Distance-based price surcharge
  const { finalPrice, surchargePercent } = hasDistance && worker.pricePerHour
    ? calculateDistancePricing(worker.distance, worker.pricePerHour)
    : { finalPrice: worker.pricePerHour ?? 0, surchargePercent: 0 };

  if (compact) {
    return (
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4
                       flex items-center gap-4 hover:shadow-md hover:-translate-y-0.5
                       transition-all duration-200">
        <div className="w-12 h-12 rounded-xl overflow-hidden bg-gray-100 shrink-0">
          {worker.profileImageUrl ? (
            <img src={worker.profileImageUrl} alt={worker.name}
                 className="w-full h-full object-cover" />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-2xl">👷</div>
          )}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <p className="font-semibold text-gray-900 text-sm truncate">{worker.name}</p>
            {worker.isVerified && (
              <span className="text-[10px] font-bold text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded shrink-0">
                ✓
              </span>
            )}
          </div>
          <p className="text-gray-400 text-xs truncate">{worker.categoryName}</p>
          <StarRating rating={worker.rating} />
        </div>
        <div className="text-right shrink-0">
          {hasDistance && (
            <p className="text-xs font-medium text-blue-600">{formatDistance(worker.distance)}</p>
          )}
          {worker.pricePerHour > 0 && (
            <p className="text-xs text-gray-500 mt-0.5">₹{worker.pricePerHour}/hr</p>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden
                     hover:shadow-lg hover:-translate-y-1 transition-all duration-200 group">
      {/* Top gradient band */}
      <div
        className="h-20 relative"
        style={{ background: 'linear-gradient(135deg, var(--color-brand,#2563eb), #7c3aed)' }}
      >
        {hasDistance && (
          <div className="absolute top-3 right-3 px-2.5 py-1 rounded-full bg-white/20
                           backdrop-blur-sm text-white text-xs font-semibold">
            📍 {formatDistance(worker.distance)}
          </div>
        )}
        {worker.isVerified && (
          <div className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-blue-600/80
                           backdrop-blur-sm text-white text-xs font-bold">
            ✓ Verified
          </div>
        )}
      </div>

      <div className="px-5 pb-5">
        {/* Avatar overlapping the band */}
        <div className="flex items-end gap-4 -mt-8 mb-4">
          <div className="w-16 h-16 rounded-2xl overflow-hidden border-4 border-white
                          shadow-md bg-gray-100 shrink-0">
            {worker.profileImageUrl ? (
              <img src={worker.profileImageUrl} alt={worker.name}
                   className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-3xl">👷</div>
            )}
          </div>
          <div className="pb-1 min-w-0">
            <h3 className="font-bold text-gray-900 text-base truncate">{worker.name}</h3>
            <p className="text-gray-400 text-sm truncate">{worker.categoryName}</p>
          </div>
        </div>

        {/* Rating */}
        <div className="flex items-center gap-2 mb-3">
          <StarRating rating={worker.rating} size="md" />
          <span className="text-gray-700 font-semibold text-sm">
            {(worker.rating ?? 0).toFixed(1)}
          </span>
          <span className="text-gray-400 text-xs">({worker.reviewCount ?? 0} reviews)</span>
        </div>

        {/* Bio snippet */}
        {worker.bio && (
          <p className="text-gray-500 text-sm leading-relaxed line-clamp-2 mb-3">{worker.bio}</p>
        )}

        {/* Skills */}
        {worker.skills?.length > 0 && (
          <div className="flex flex-wrap gap-1 mb-4">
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

        {/* Price + CTA */}
        <div className="flex items-center justify-between pt-3 border-t border-gray-100">
          <div>
            {worker.pricePerHour > 0 ? (
              <>
                <p className="text-xl font-bold text-gray-900">
                  ₹{finalPrice}
                  <span className="text-sm font-normal text-gray-400">/hr</span>
                </p>
                {surchargePercent > 0 && (
                  <p className="text-xs text-amber-600">
                    +{surchargePercent}% travel surcharge
                  </p>
                )}
              </>
            ) : (
              <p className="text-sm text-gray-400">Rate not set</p>
            )}
          </div>
          <button
            onClick={() => onBook?.(worker)}
            className="px-4 py-2 rounded-xl text-white text-sm font-semibold
                       transition-all active:scale-95 btn-brand"
            style={{ backgroundColor: 'var(--color-brand, #2563eb)' }}
          >
            Book Now
          </button>
        </div>
      </div>
    </div>
  );
}

// React.memo prevents re-render unless worker data actually changes
export default React.memo(WorkerCard, (prev, next) =>
  prev.worker.id          === next.worker.id &&
  prev.worker.isAvailable === next.worker.isAvailable &&
  prev.worker.rating      === next.worker.rating &&
  prev.worker.distance    === next.worker.distance,
);