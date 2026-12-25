interface SkeletonProps {
  className?: string;
  label?: string;
}

export function Skeleton({ className = "h-6 w-full", label = "Cargando" }: SkeletonProps) {
  return (
    <div role="status" aria-label={label} className={`animate-pulse rounded-control bg-track ${className}`}>
      <span className="sr-only">{label}</span>
    </div>
  );
}
