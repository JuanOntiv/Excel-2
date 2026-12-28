import { Moon, Sun } from "lucide-react";

const ICON = "absolute inset-0 transition-[rotate,scale,opacity] duration-500 ease-out";

/**
 * El modo al que se cambiaría: luna en claro, sol en oscuro. Están los dos y se
 * alternan con `.dark`, así el giro solo ocurre al cambiar de tema y no cada
 * vez que se monta una pantalla.
 */
export function ThemeIcon({ size = 20 }: { size?: number }) {
  return (
    <span aria-hidden="true" className="relative inline-block shrink-0" style={{ width: size, height: size }}>
      <Moon size={size} fill="currentColor" className={`${ICON} text-moon dark:rotate-180 dark:scale-0 dark:opacity-0`} />
      <Sun size={size} className={`${ICON} text-sun not-dark:-rotate-180 not-dark:scale-0 not-dark:opacity-0`} />
    </span>
  );
}
