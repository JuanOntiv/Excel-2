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
  /** Sobre una tarjeta lima los colores no cambian con el tema. */
  onLime?: boolean;
}

export function ProgressBar({ value, label, tone = "lime", onLime }: ProgressBarProps) {
  const percent = Math.min(100, Math.max(0, value || 0));
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(percent)}
      className={`h-3 w-full overflow-hidden rounded-full ${onLime ? "bg-[#94b622]" : "bg-track"}`}
    >
      <div
        className={`h-full rounded-full ${onLime ? (tone === "wine" ? "bg-wine" : "bg-on-accent") : TONES[tone]}`}
        style={{ width: `${percent}%` }}
      />
    </div>
  );
}
