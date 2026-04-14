interface StatsCardProps {
  label: string;
  value: number | string;
  icon: string;
  description?: string;
  colorClass?: string;
}

export function StatsCard({ label, value, icon, description, colorClass = "bg-primary-50 text-primary-600" }: StatsCardProps) {
  return (
    <div className="card flex items-start gap-4">
      <div className={`shrink-0 rounded-xl p-3 text-2xl ${colorClass}`} aria-hidden="true">
        {icon}
      </div>
      <div>
        <p className="text-sm text-surface-500 font-medium">{label}</p>
        <p className="text-3xl font-bold text-surface-900 mt-0.5">{value}</p>
        {description && <p className="text-xs text-surface-400 mt-1">{description}</p>}
      </div>
    </div>
  );
}
