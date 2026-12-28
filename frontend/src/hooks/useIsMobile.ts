import { useSyncExternalStore } from "react";

// Mismo corte que `md:` de Tailwind. Sin matchMedia (jsdom) se asume escritorio.
const QUERY = "(width < 48rem)";

function subscribe(onChange: () => void) {
  const media = window.matchMedia?.(QUERY);
  media?.addEventListener("change", onChange);
  return () => media?.removeEventListener("change", onChange);
}

const isMobile = () => window.matchMedia?.(QUERY).matches ?? false;

export function useIsMobile(): boolean {
  return useSyncExternalStore(subscribe, isMobile);
}
