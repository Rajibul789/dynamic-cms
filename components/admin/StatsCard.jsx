import { StatsCardSkeleton } from '@/components/shared/LoadingSpinner';

export default function StatsCard({
  label,
  value,
  icon,
  sub,
  trend,      // 'up' | 'down' | null
  trendValue, // e.g. '+12%'
  loading = false,
  accentColor = 'brand', // 'brand' | 'emerald' | 'amber' | 'red'
}) {
  if (loading) return <StatsCardSkeleton />;

  const accents = {
    brand:   { bg: 'bg-brand-500/10',   text: 'text-brand-400',   ring: 'ring-brand-500/20'   },
    emerald: { bg: 'bg-emerald-500/10', text: 'text-emerald-400', ring: 'ring-emerald-500/20' },
    amber:   { bg: 'bg-amber-500/10',   text: 'text-amber-400',   ring: 'ring-amber-500/20'   },
    red:     { bg: 'bg-red-500/10',     text: 'text-red-400',     ring: 'ring-red-500/20'     },
  };

  const accent = accents[accentColor] ?? accents.brand;

  return (
    <div className="group bg-admin-card border border-admin-border rounded-2xl p-5
                    flex items-start gap-4 transition-all duration-200
                    hover:border-white/10 hover:shadow-card-hover hover:-translate-y-0.5">
      {/* Icon */}
      <div className={`p-3 rounded-xl ${accent.bg} ring-1 ${accent.ring} shrink-0
                       transition-transform duration-200 group-hover:scale-110`}>
        <span className={`text-xl ${accent.text}`}>{icon}</span>
      </div>

      {/* Content */}
      <div className="min-w-0 flex-1">
        <p className="text-2xs font-semibold text-admin-muted uppercase tracking-widest mb-1.5">
          {label}
        </p>
        <div className="flex items-end gap-2">
          <p className="text-3xl font-bold text-admin-text tabular-nums leading-none">
            {value ?? '—'}
          </p>
          {trend && trendValue && (
            <span className={`text-xs font-semibold mb-0.5 flex items-center gap-0.5
                              ${trend === 'up' ? 'text-emerald-400' : 'text-red-400'}`}>
              {trend === 'up' ? '↑' : '↓'} {trendValue}
            </span>
          )}
        </div>
        {sub && (
          <p className="text-admin-muted text-xs mt-1.5 truncate">{sub}</p>
        )}
      </div>
    </div>
  );
}