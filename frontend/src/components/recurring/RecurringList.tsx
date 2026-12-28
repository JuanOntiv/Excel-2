import { useState } from "react";
import { Ban, EllipsisVertical, Pause, Pencil, Play, Zap } from "lucide-react";
import { CategoryMark } from "../categories/CategoryMark";
import { Dialog } from "../ui/Dialog";
import { EmptyState } from "../ui/EmptyState";
import { Pager } from "../ui/Pager";
import { FREQUENCY_LABELS } from "./frequencyLabels";
import { usePages } from "../../hooks/usePages";
import { useIsMobile } from "../../hooks/useIsMobile";
import { formatDateOnly, formatSignedCurrency, todayKey } from "../../utils/date";
import type { Category, RecurringStatus, RecurringTransaction } from "../../types";

interface Props {
  items: RecurringTransaction[];
  categories: Category[];
  onEdit: (t: RecurringTransaction) => void;
  onPause: (t: RecurringTransaction) => void;
  onResume: (t: RecurringTransaction) => void;
  onCancel: (t: RecurringTransaction) => void;
  onExecuteNow: (t: RecurringTransaction) => void;
}

const GROUPS: { status: RecurringStatus; title: string }[] = [
  { status: "active", title: "Activas" },
  { status: "paused", title: "Pausadas" },
  { status: "cancelled", title: "Canceladas" },
];

const PAGE_SIZE = 10;

const ACTION =
  "inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-control text-muted hover:bg-chip hover:text-ink";

/** "29 dic"; lleva el año solo si no es el actual. */
function nextDate(date: string): string {
  const sameYear = date.slice(0, 4) === todayKey().slice(0, 4);
  return formatDateOnly(date, { day: "numeric", month: "short", year: sameYear ? undefined : "numeric" });
}

export function RecurringList({ items, categories, onEdit, onPause, onResume, onCancel, onExecuteNow }: Props) {
  const isMobile = useIsMobile();
  // En móvil las acciones van en una hoja, con su nombre escrito.
  const [menuFor, setMenuFor] = useState<RecurringTransaction | null>(null);

  // Se ordena por estado antes de cortar: así cada grupo sigue junto entre páginas.
  const sorted = GROUPS.flatMap(({ status }) => items.filter((t) => t.status === status));
  const { visible, page, totalPages, setPage } = usePages(sorted, PAGE_SIZE);

  if (items.length === 0) {
    return <EmptyState title="Sin recurrentes todavía" text="Anota tus pagos fijos para saber cuánto puedes gastar." />;
  }

  function actions(t: RecurringTransaction) {
    if (t.status === "cancelled") return [];
    const cancel = { label: "Cancelar", icon: Ban, run: onCancel };
    if (t.status === "paused") return [{ label: "Reanudar", icon: Play, run: onResume }, cancel];
    return [
      { label: "Registrar ahora", icon: Zap, run: onExecuteNow },
      { label: "Editar", icon: Pencil, run: onEdit },
      { label: "Pausar", icon: Pause, run: onPause },
      cancel,
    ];
  }

  return (
    <div className="flex flex-col gap-4">
      {GROUPS.map(({ status, title }) => {
        const group = visible.filter((t) => t.status === status);
        if (group.length === 0) return null;
        return (
          <div key={status}>
            <h3 className="text-sm font-bold text-muted">{title}</h3>
            <ul aria-label={title} className="divide-y divide-line">
              {group.map((t) => {
                const category = categories.find((c) => c.id === t.category_id);
                return (
                  <li key={t.id} className="flex items-center gap-3 py-2.5">
                    <CategoryMark category={category} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-3">
                        <p className="min-w-0 font-semibold">{t.name}</p>
                        <p className={`font-bold whitespace-nowrap tabular-nums ${t.type === "income" ? "text-income" : "text-ink"}`}>
                          {formatSignedCurrency(t.amount, t.type)}
                        </p>
                      </div>
                      <p className="flex flex-wrap gap-x-2 text-xs text-muted">
                        <span>{FREQUENCY_LABELS[t.frequency]}</span>
                        <span>{category?.name ?? "Sin categoría"}</span>
                        {status !== "cancelled" && (
                          <span>
                            Próxima: <span>{nextDate(t.next_execution)}</span>
                          </span>
                        )}
                        <span>{t.auto_execute ? "Se registra sola" : "Pide confirmación"}</span>
                      </p>
                    </div>
                    {status !== "cancelled" &&
                      (isMobile ? (
                        <button
                          type="button"
                          aria-label={`Acciones de ${t.name}`}
                          onClick={() => setMenuFor(t)}
                          className={`${ACTION} -mr-3`}
                        >
                          <EllipsisVertical size={18} aria-hidden="true" />
                        </button>
                      ) : (
                        <div className="-mr-3 flex shrink-0 min-w-44 justify-end">
                          {actions(t).map(({ label, icon: Icon, run }) => (
                            <button
                              key={label}
                              type="button"
                              aria-label={`${label} ${t.name}`}
                              title={label}
                              onClick={() => run(t)}
                              className={ACTION}
                            >
                              <Icon size={18} aria-hidden="true" />
                            </button>
                          ))}
                        </div>
                      ))}
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
      <Pager label="Páginas de recurrentes" page={page} totalPages={totalPages} onChange={setPage} />
      {menuFor && (
        <Dialog title={menuFor.name} onClose={() => setMenuFor(null)}>
          <div className="flex flex-col gap-1">
            {actions(menuFor).map(({ label, icon: Icon, run }) => (
              <button
                key={label}
                type="button"
                onClick={() => {
                  setMenuFor(null);
                  run(menuFor);
                }}
                className="flex min-h-11 w-full items-center gap-3 rounded-chip px-3 text-sm font-semibold hover:bg-chip"
              >
                <Icon size={18} aria-hidden="true" />
                {label}
              </button>
            ))}
          </div>
        </Dialog>
      )}
    </div>
  );
}
