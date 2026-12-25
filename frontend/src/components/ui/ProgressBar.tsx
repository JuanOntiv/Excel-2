type Tone = "lime" | "ink" | "wine";

// El vino casi no se distingue sobre oscuro: ahí la barra va en gris.
const TONES: Record<Tone, string> = {
  lime: "bg-lime",
  ink: "bg-ink",
  wine: "bg-wine dark:bg-bar",
};

interface ProgressBarProps {
  value: number;
  label: string;
  tone?: Tone;
}

export function ProgressBar({ value, label, tone = "lime" }: ProgressBarProps) {
  const percent = Math.min(100, Math.max(0, value || 0));
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(percent)}
      className="h-3 w-full overflow-hidden rounded-full bg-track"
    >
      <div className={`h-full rounded-full ${TONES[tone]}`} style={{ width: `${percent}%` }} />
    </div>
  );
}
