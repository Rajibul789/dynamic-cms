export default function StatsCard({ label, value, icon, sub, loading = false }) {
  return (
    <div className="bg-admin-card border border-admin-border rounded-2xl p-5 flex items-start gap-4">
      <div className="p-2.5 rounded-xl bg-brand-500/10 text-brand-400 shrink-0 text-xl">
        {icon}
      </div>
      <div className="min-w-0">
        <p className="text-admin-muted text-xs font-medium uppercase tracking-wider mb-1">{label}</p>
        {loading ? (
          <div className="h-7 w-16 bg-admin-border rounded animate-pulse" />
        ) : (
          <p className="text-2xl font-bold text-admin-text tabular-nums">{value ?? '—'}</p>
        )}
        {sub && !loading && (
          <p className="text-admin-muted text-xs mt-0.5">{sub}</p>
        )}
      </div>
    </div>
  );
}