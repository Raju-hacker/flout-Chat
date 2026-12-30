import { cn } from '@project/components/lib/utils';

/**
 * Circular SVG progress indicator displaying exact completion percentage (0–100%).
 */
export function ProgressRing({
  percent,
  size = 36,
  strokeWidth = 3,
  showLabel = true,
  className,
}: {
  percent: number;
  size?: number;
  strokeWidth?: number;
  showLabel?: boolean;
  className?: string;
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  const r = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * r;
  const offset = circumference * (1 - clamped / 100);

  return (
    <span
      className={cn('relative inline-flex shrink-0 items-center justify-center', className)}
      style={{ width: size, height: size }}
      aria-label={`${clamped}%`}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          className="opacity-25"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          className="transition-[stroke-dashoffset] duration-150 ease-out"
        />
      </svg>
      {showLabel && (
        <span
          className="absolute font-bold leading-none tabular-nums"
          style={{ fontSize: Math.max(8, Math.round(size * 0.27)) }}
        >
          {clamped}%
        </span>
      )}
    </span>
  );
}
