import { Ban, Pause, Pencil, Play, Zap } from "lucide-react";
import { CategoryMark } from "../categories/CategoryMark";
import { EmptyState } from "../ui/EmptyState";
import { FREQUENCY_LABELS } from "./frequencyLabels";
import { formatDateOnly, formatSignedCurrency } from "../../utils/date";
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

export function RecurringList({ items, categories, onEdit, onPause, onResume, onCancel, onExecuteNow }: Props) {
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
        const group = items.filter((t) => t.status === status);
        if (group.length === 0) return null;
        return (
          <div key={status}>
            <h3 className="text-sm font-bold text-muted">{title}</h3>
            <ul aria-label={title} className="divide-y divide-line">
              {group.map((t) => {
                const category = categories.find((c) => c.id === t.category_id);
                return (
                  <li key={t.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3">
                    <CategoryMark category={category} />
                    <div className="min-w-0 flex-1 basis-40">
                      <p className="font-semibold">{t.name}</p>
                      {t.description && <p className="text-sm text-muted">{t.description}</p>}
                      <p className="flex flex-wrap gap-x-2 text-sm text-muted">
                        <span>{FREQUENCY_LABELS[t.frequency]}</span>
                        <span>{category?.name ?? "Sin categoría"}</span>
                        {status !== "cancelled" && (
                          <span>
                            Próxima: <span>{formatDateOnly(t.next_execution)}</span>
                          </span>
                        )}
                        <span>{t.auto_execute ? "Se registra sola" : "Pide confirmación"}</span>
                      </p>
                    </div>
                    <p className={`ml-auto font-bold tabular-nums ${t.type === "income" ? "text-income" : "text-ink"}`}>
                      {formatSignedCurrency(t.amount, t.type)}
                    </p>
                    {status !== "cancelled" && (
                      <div className="flex w-full justify-end">
                        {actions(t).map(({ label, icon: Icon, run }) => (
                          <button
                            key={label}
                            type="button"
                            aria-label={`${label} ${t.name}`}
                            title={label}
                            onClick={() => run(t)}
                            className="inline-flex h-11 w-11 items-center justify-center rounded-control text-muted hover:bg-chip hover:text-ink"
                          >
                            <Icon size={18} aria-hidden="true" />
                          </button>
                        ))}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </div>
  );
}
