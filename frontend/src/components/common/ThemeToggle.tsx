import { Moon, Sun } from "lucide-react";
import { useTheme } from "../../context/ThemeContextValue";

export function ThemeToggle({ surface }: { surface?: boolean }) {
  const { theme, toggleTheme } = useTheme();
  const Icon = theme === "dark" ? Sun : Moon;

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={theme === "dark" ? "Cambiar a modo claro" : "Cambiar a modo oscuro"}
      className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-control text-ink hover:opacity-90 ${surface ? "bg-card dark:bg-chip" : "bg-chip"}`}
    >
      <Icon size={20} aria-hidden="true" />
    </button>
  );
}
