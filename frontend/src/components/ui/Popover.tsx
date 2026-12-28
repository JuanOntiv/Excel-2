import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { MouseEvent, ReactNode, RefObject } from "react";
import { createPortal } from "react-dom";

// Separación con el ancla y margen mínimo, por defecto, con los bordes de la pantalla.
const GAP = 4;
const MARGIN = 8;
const FOCUSABLE = "a[href], button, input, select, textarea, [tabindex]";

// Menús abiertos, en orden: uno posterior puede haberse abierto desde dentro de otro.
const openPopovers: HTMLElement[] = [];

// Pulsar en el menú (o en su barra de desplazamiento) no mueve el foco, salvo sobre un control.
function keepFocus(event: MouseEvent) {
  if (!(event.target as Element).closest(FOCUSABLE)) event.preventDefault();
}

// Fuera de la pantalla o de la parte visible de su ventana.
function isOutOfView(anchor: HTMLElement | null): boolean {
  if (!anchor) return false;
  const rect = anchor.getBoundingClientRect();
  const panel = anchor.closest('[role="dialog"]')?.getBoundingClientRect();
  const top = Math.max(0, panel?.top ?? 0);
  const bottom = Math.min(document.documentElement.clientHeight || window.innerHeight, panel?.height ? panel.bottom : Infinity);
  return rect.height > 0 && (rect.bottom <= top || rect.top >= bottom);
}

interface PopoverProps {
  anchorRef: RefObject<HTMLElement | null>;
  onClose: () => void;
  className?: string;
  matchWidth?: boolean;
  /** Alto máximo en píxeles; el menú es el único que se desplaza. */
  maxHeight?: number;
  /** Margen mínimo con los bordes de la pantalla. */
  margin?: number;
  children: ReactNode;
}

/**
 * Menú flotante fuera del formulario, para que no lo recorte. Si el ancla está en una ventana modal
 * va dentro de ella: VoiceOver no llega a lo que queda fuera.
 */
export function Popover(props: PopoverProps) {
  const [container, setContainer] = useState<Element | null>(null);
  // Marca el sitio donde se abre, para saber si está en una ventana. Se resuelve antes de pintar.
  const locate = useCallback((node: HTMLElement | null) => {
    if (node) setContainer(node.closest('[aria-modal="true"]') ?? document.body);
  }, []);

  return container ? createPortal(<Menu {...props} />, container) : <span ref={locate} hidden />;
}

function Menu({ anchorRef, onClose, className = "", matchWidth, maxHeight = Infinity, margin = MARGIN, children }: PopoverProps) {
  const ref = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  function place() {
    const anchor = anchorRef.current;
    const popover = ref.current;
    if (!anchor || !popover) return;
    const rect = anchor.getBoundingClientRect();
    const { clientWidth, clientHeight } = document.documentElement;
    // En una ventana de escritorio muy estrecha la barra de desplazamiento resta sitio.
    popover.style.maxWidth = `${clientWidth - 2 * margin}px`;

    if (matchWidth) popover.style.width = `${rect.width}px`;
    // Alto sin recortar. No se quita maxHeight para medirlo: eso devolvería el desplazamiento arriba.
    const natural = popover.scrollHeight + popover.offsetHeight - popover.clientHeight;
    const height = Math.min(natural, maxHeight);
    const below = clientHeight - rect.bottom - GAP - margin;
    const above = rect.top - GAP - margin;
    const upwards = height > below && above > below;
    const space = Math.max(upwards ? above : below, 0);

    popover.style.maxHeight = `${Math.min(space, maxHeight)}px`;
    popover.style.top = `${upwards ? rect.top - GAP - Math.min(height, space) : rect.bottom + GAP}px`;
    const maxLeft = clientWidth - popover.offsetWidth - margin;
    popover.style.left = `${Math.max(margin, Math.min(rect.left, maxLeft))}px`;
  }

  const placeRef = useRef(place);

  useLayoutEffect(() => {
    onCloseRef.current = onClose;
    placeRef.current = place;
    place();
  });

  useEffect(() => {
    const popover = ref.current!;
    const reposition = () => placeRef.current();
    // El desplazamiento del propio menú no lo mueve (y recolocarlo lo devolvería arriba).
    const onScroll = (event: Event) => {
      if (popover.contains(event.target as Node)) return;
      if (isOutOfView(anchorRef.current)) onCloseRef.current();
      else reposition();
    };
    // Las etiquetas del campo son parte de él: pulsarlas no es "fuera" ni le quita el foco.
    const onLabel = (target: Node) =>
      Array.from((anchorRef.current as HTMLButtonElement | null)?.labels ?? []).some((label) => label.contains(target));
    const onMouseDown = (event: globalThis.MouseEvent) => {
      if (onLabel(event.target as Node)) event.preventDefault();
    };
    openPopovers.push(popover);
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      // Este menú y los abiertos después (la lista de meses del calendario, en otro portal) no son "fuera".
      const inside = openPopovers.slice(openPopovers.indexOf(popover)).some((open) => open.contains(target));
      if (!inside && !anchorRef.current?.contains(target) && !onLabel(target)) onCloseRef.current();
    };
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(reposition);
    observer?.observe(popover);

    window.addEventListener("resize", reposition);
    window.addEventListener("scroll", onScroll, true);
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("mousedown", onMouseDown, true);
    return () => {
      openPopovers.splice(openPopovers.indexOf(popover), 1);
      observer?.disconnect();
      window.removeEventListener("resize", reposition);
      window.removeEventListener("scroll", onScroll, true);
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("mousedown", onMouseDown, true);
    };
  }, [anchorRef]);

  return (
    <div
      ref={ref}
      onMouseDown={keepFocus}
      className={`fixed z-[60] overflow-y-auto overscroll-contain rounded-control border border-line bg-card text-ink shadow-xl ${className}`}
    >
      {children}
    </div>
  );
}
