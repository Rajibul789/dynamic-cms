export default function LoadingSpinner({ size = 'md', label = '' }) {
  const sizes = { sm: 'w-4 h-4 border-2', md: 'w-8 h-8 border-3', lg: 'w-12 h-12 border-4' };
  return (
    <span className="inline-flex flex-col items-center gap-2" role="status" aria-label={label || 'Loading'}>
      <span
        className={`${sizes[size]} border-brand-500/30 border-t-brand-500 rounded-full animate-spin`}
      />
      {label && <span className="text-admin-muted text-sm">{label}</span>}
    </span>
  );
}