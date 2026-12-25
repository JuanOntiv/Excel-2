import { useState, useRef, useEffect, useLayoutEffect } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import {
  Bell,
  X,
  Repeat,
  Clock,
  Trophy,
  AlertTriangle,
  XCircle,
  CheckCheck,
} from "lucide-react";
import { useNotifications } from "../../context/NotificationContextValue";
import { useIsMobile } from "../../hooks/useIsMobile";
import { Dialog } from "../ui/Dialog";
import type { AppNotification, NotificationType } from "../../types";

// Icono + color por tipo de notificación (tokens semánticos).
const TYPE_META: Record<NotificationType, { icon: typeof Bell; color: string }> = {
  RECURRING_EXECUTED: { icon: Repeat, color: "text-ink" },
  RECURRING_FAILED: { icon: AlertTriangle, color: "text-danger" },
  RECURRING_PENDING: { icon: Clock, color: "text-ink" },
  TRANSACTION_CREATED: { icon: Bell, color: "text-ink" },
  TRANSACTION_UPDATED: { icon: Bell, color: "text-ink" },
  TRANSACTION_DELETED: { icon: Bell, color: "text-danger" },
  SECURITY_PASSWORD_CHANGED: { icon: AlertTriangle, color: "text-ink" },
  SECURITY_ADMIN_PASSWORD_RESET: { icon: AlertTriangle, color: "text-ink" },
  SECURITY_ACCOUNT_DEACTIVATED: { icon: AlertTriangle, color: "text-danger" },
  SECURITY_SESSIONS_CLOSED: { icon: AlertTriangle, color: "text-ink" },
  SECURITY_ACCOUNT_REACTIVATED: { icon: Bell, color: "text-ink" },
  GOAL_ACHIEVED: { icon: Trophy, color: "text-income" },
  GOAL_EXCEEDED: { icon: AlertTriangle, color: "text-danger" },
  GOAL_FAILED: { icon: XCircle, color: "text-danger" },
};

// entity_type del backend → ruta del frontend.
const ENTITY_ROUTE: Record<string, string> = {
  recurring_transaction: "/recurring",
  goal: "/goals",
  transaction_income: "/movements?type=income",
  transaction_expense: "/movements?type=expense",
  user: "/settings",
};

// Ancho del panel y margen mínimo contra los bordes de la pantalla.
// Deben coincidir con las clases `w-80` y `max-w-[calc(100vw-2rem)]` de abajo.
const PANEL_WIDTH = 320;
const VIEWPORT_MARGIN = 16;

function relativeTime(iso: string): string {
  const then = new Date(iso).getTime();
  const diff = Date.now() - then;
  const min = Math.floor(diff / 60000);
  if (min < 1) return "ahora";
  if (min < 60) return `hace ${min} min`;
  const hrs = Math.floor(min / 60);
  if (hrs < 24) return `hace ${hrs} h`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `hace ${days} d`;
  return new Date(iso).toLocaleDateString();
}

export function NotificationBell({ align = "right" }: { align?: "right" | "left" }) {
  const { notifications, unreadCount, markRead, markAllRead, remove } = useNotifications();
  const [open, setOpen] = useState(false);
  const [shift, setShift] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const isMobile = useIsMobile();

  // En móvil es un Dialog (fuera de `ref`), que ya maneja Escape y su botón de cerrar.
  useEffect(() => {
    if (!open || isMobile) return;
    function handleClickOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, isMobile]);

  // El panel se ancla al botón, y según dónde esté la campana sus 320px podrían
  // salirse de la pantalla. Medimos el botón y lo desplazamos lo justo.
  useLayoutEffect(() => {
    if (!open || isMobile) return;
    function reposition() {
      const anchor = ref.current?.getBoundingClientRect();
      if (!anchor) return;
      const vw = document.documentElement.clientWidth;
      const width = Math.min(PANEL_WIDTH, vw - VIEWPORT_MARGIN * 2);
      // Posición natural del panel según el anclaje, sin corregir.
      const left = align === "right" ? anchor.right - width : anchor.left;
      const clamped = Math.min(
        Math.max(left, VIEWPORT_MARGIN),
        vw - VIEWPORT_MARGIN - width,
      );
      setShift(clamped - left);
    }
    reposition();
    window.addEventListener("resize", reposition);
    return () => window.removeEventListener("resize", reposition);
  }, [open, align, isMobile]);

  function handleClick(n: AppNotification) {
    if (!n.is_read) markRead(n.id);
    const route = n.entity_type ? ENTITY_ROUTE[n.entity_type] : undefined;
    if (route) {
      setOpen(false);
      navigate(route);
    }
  }

  const content = (
    <>
      {unreadCount > 0 && (
        <button
          type="button"
          onClick={() => markAllRead()}
          className="flex min-h-11 items-center gap-2 px-4 text-sm font-semibold text-ink hover:underline"
        >
          <CheckCheck size={16} aria-hidden="true" /> Marcar todas como leídas
        </button>
      )}

      {notifications.length === 0 ? (
        <p className="px-4 py-8 text-center text-sm text-muted">No tienes avisos.</p>
      ) : (
        <ul className={isMobile ? "" : "max-h-96 overflow-y-auto"}>
          {notifications.map((n) => {
            const meta = TYPE_META[n.type];
            const Icon = meta?.icon ?? Bell;
            return (
              <li key={n.id} className="flex items-start gap-1 border-t border-line">
                <button
                  type="button"
                  onClick={() => handleClick(n)}
                  className="flex min-w-0 flex-1 items-start gap-3 px-4 py-3 text-left hover:bg-chip"
                >
                  <Icon size={17} aria-hidden="true" className={`mt-0.5 shrink-0 ${meta?.color ?? "text-ink"}`} />
                  <span className="min-w-0 flex-1 wrap-anywhere">
                    <span className="flex items-center gap-2">
                      <span className={`text-sm ${n.is_read ? "text-muted" : "font-bold text-ink"}`}>{n.title}</span>
                      {!n.is_read && (
                        <>
                          <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full bg-gold" />
                          <span className="sr-only">Sin leer</span>
                        </>
                      )}
                    </span>
                    <span className="mt-0.5 block text-xs text-muted">{n.message}</span>
                    <span className="mt-1 block text-[11px] text-muted">{relativeTime(n.created_at)}</span>
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => remove(n.id)}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-control text-muted hover:text-danger"
                  aria-label={`Descartar aviso: ${n.title}`}
                >
                  <X size={16} aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="relative flex h-11 w-11 items-center justify-center rounded-control text-muted hover:bg-chip hover:text-ink"
        aria-label={unreadCount > 0 ? `Avisos, ${unreadCount} sin leer` : "Avisos"}
        aria-expanded={open}
      >
        <Bell size={20} aria-hidden="true" />
        {unreadCount > 0 && (
          <span
            aria-hidden="true"
            className="absolute top-0.5 right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-gold px-1 text-[10px] font-bold text-on-accent"
          >
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {open &&
        (isMobile ? (
          // Portal: dentro del encabezado fijo, la barra inferior taparía la ventana.
          createPortal(
            <Dialog title="Avisos" onClose={() => setOpen(false)}>
              <div className="-mx-4">{content}</div>
            </Dialog>,
            document.body
          )
        ) : (
          <div
            style={shift ? { transform: `translateX(${shift}px)` } : undefined}
            className={`absolute z-50 mt-2 w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-control border border-line bg-card text-ink shadow-xl ${
              align === "right" ? "right-0" : "left-0"
            }`}
          >
            <h2 className="px-4 py-3 text-base font-bold">Avisos</h2>
            {content}
          </div>
        ))}
    </div>
  );
}
