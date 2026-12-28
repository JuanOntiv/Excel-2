import { useSyncExternalStore } from "react";

// Puntero principal táctil (teléfono o tableta). Sin matchMedia (jsdom) se asume ratón.
const QUERY = "(pointer: coarse)";

function subscribe(onChange: () => void) {
  const media = window.matchMedia?.(QUERY);
  media?.addEventListener("change", onChange);
  return () => media?.removeEventListener("change", onChange);
}

const isTouch = () => window.matchMedia?.(QUERY).matches ?? false;

export function useIsTouch(): boolean {
  return useSyncExternalStore(subscribe, isTouch);
}
