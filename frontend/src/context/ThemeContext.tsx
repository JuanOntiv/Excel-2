import { useState, useLayoutEffect } from "react";
import type { ReactNode } from "react";

export type Theme = "light" | "dark";

export interface ThemeContextType {
  theme: Theme;
  /** `origin`: el control pulsado; el tema nuevo se abre desde ahí. */
  toggleTheme: (origin?: Element) => void;
}

import { ThemeContext } from "./ThemeContextValue";
import { revealFrom } from "../utils/themeReveal";

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>(() => {
    const saved = localStorage.getItem("theme") as Theme | null;
    return saved || "light";
  });

  // De layout: la clase debe estar puesta antes de que se pinte o se fotografíe la página.
  useLayoutEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    localStorage.setItem("theme", theme);
  }, [theme]);

  function toggleTheme(origin?: Element) {
    revealFrom(origin, () => setTheme((prev) => (prev === "light" ? "dark" : "light")));
  }

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}
