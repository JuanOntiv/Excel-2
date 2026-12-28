import { flushSync } from "react-dom";

/**
 * Aplica `update` abriendo el resultado en círculo desde el centro de `origin`
 * (la animación está en index.css). Sin soporte del navegador, o con «reducir
 * movimiento», el cambio es inmediato.
 */
export function revealFrom(origin: Element | undefined, update: () => void) {
  if (
    !origin ||
    typeof document.startViewTransition !== "function" ||
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    update();
    return;
  }

  const box = origin.getBoundingClientRect();
  const x = box.left + box.width / 2;
  const y = box.top + box.height / 2;
  // Hasta la esquina más lejana, para cubrir toda la pantalla.
  const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));

  const { style } = document.documentElement;
  style.setProperty("--reveal-x", `${x}px`);
  style.setProperty("--reveal-y", `${y}px`);
  style.setProperty("--reveal-radius", `${radius}px`);

  // El navegador fotografía la página al terminar el callback: el DOM ya debe estar actualizado.
  const transition = document.startViewTransition(() => flushSync(update));
  // Otro cambio seguido (o una pestaña oculta) cancela la animación, no el cambio de tema.
  transition.ready.catch(() => {});
}
