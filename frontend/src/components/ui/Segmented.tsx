interface SegmentedProps<T extends string> {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T, button: HTMLButtonElement) => void;
  disabled?: boolean;
  /** Sobre el fondo de la página, no dentro de una tarjeta. */
  surface?: boolean;
}

export function Segmented<T extends string>({ label, value, options, onChange, disabled, surface }: SegmentedProps<T>) {
  return (
    <div role="group" aria-label={label} className={`inline-flex max-w-full flex-wrap gap-1 rounded-control p-1 ${surface ? "bg-card dark:bg-chip" : "bg-chip"}`}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={(e) => onChange(option.value, e.currentTarget)}
          disabled={disabled}
          className={`min-h-11 min-w-11 flex-auto whitespace-nowrap rounded-chip px-2 sm:px-4 text-sm font-semibold disabled:opacity-60 ${
            option.value === value ? "bg-hero text-white dark:bg-lime dark:text-on-accent" : "text-muted hover:text-ink"
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
