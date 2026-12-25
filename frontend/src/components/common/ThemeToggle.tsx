import { Moon, Sun } from "lucide-react";
import { useTheme } from "../../context/ThemeContextValue";

export function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();
  const Icon = theme === "dark" ? Sun : Moon;

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={theme === "dark" ? "Cambiar a modo claro" : "Cambiar a modo oscuro"}
      className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-control bg-chip text-ink hover:opacity-90"
    >
      <Icon size={20} aria-hidden="true" />
    </button>
  );
}
