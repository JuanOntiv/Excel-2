import { useTheme } from "../../context/ThemeContextValue";
import { ThemeIcon } from "./ThemeIcon";

const LOOK = {
  chip: "bg-chip text-ink hover:opacity-90",
  surface: "bg-card text-ink hover:opacity-90 dark:bg-chip",
  // Igual que la campana de avisos, para ir a su lado.
  plain: "-mr-1 text-muted hover:bg-chip hover:text-ink md:-mr-2",
};

export function ThemeToggle({ look = "chip" }: { look?: keyof typeof LOOK }) {
  const { theme, toggleTheme } = useTheme();

  return (
    <button
      type="button"
      onClick={(e) => toggleTheme(e.currentTarget)}
      aria-label={theme === "dark" ? "Cambiar a modo claro" : "Cambiar a modo oscuro"}
      className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-control ${LOOK[look]}`}
    >
      <ThemeIcon />
    </button>
  );
}
