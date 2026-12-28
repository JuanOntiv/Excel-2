import { CheckCircle2, AlertCircle, Info, X } from "lucide-react";
import { useToast } from "../../context/ToastContextValue";
import type { ToastType } from "../../context/ToastContext";

const ICONS: Record<ToastType, typeof CheckCircle2> = {
  success: CheckCircle2,
  error: AlertCircle,
  info: Info,
};

// Color del icono por tipo.
const ACCENT: Record<ToastType, string> = {
  success: "text-income",
  error: "text-danger",
  info: "text-ink",
};

export function Toaster() {
  const { toasts, dismiss } = useToast();

  if (toasts.length === 0) return null;

  return (
    <div className="fixed top-4 right-4 z-[100] flex flex-col gap-2 w-[calc(100vw-2rem)] max-w-sm">
      {toasts.map((t) => {
        const Icon = ICONS[t.type];
        return (
          <div
            key={t.id}
            role="status"
            className="flex items-center gap-3 rounded-control bg-card shadow-lg py-2 pl-4 pr-2 animate-[toast-in_0.15s_ease-out]"
          >
            <Icon size={18} aria-hidden="true" className={`shrink-0 ${ACCENT[t.type]}`} />
            <p className="min-w-0 flex-1 text-sm text-ink wrap-anywhere">{t.message}</p>
            <button
              onClick={() => dismiss(t.id)}
              className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-chip text-muted hover:text-ink"
              aria-label="Cerrar"
            >
              <X size={16} aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
