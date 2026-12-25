import { useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, Pencil, Trash2 } from "lucide-react";
import { formatDateOnly, formatDayLabel, formatSignedCurrency, todayKey } from "../../utils/date";
import type { Category, Transaction } from "../../types";
import { CategoryMark } from "../categories/CategoryMark";
import { Button } from "../ui/Button";

interface MovementListProps {
  transactions: Transaction[];
  categories: Category[];
  onEdit?: (t: Transaction) => void;
  onDelete?: (t: Transaction) => void;
}

const PAGE_SIZE = 20;

export function MovementList({ transactions, categories, onEdit, onDelete }: MovementListProps) {
  const [page, setPage] = useState(0);
  const [openId, setOpenId] = useState<string | null>(null);
  const today = todayKey();

  const sorted = [...transactions].sort((a, b) => b.date.localeCompare(a.date));
  const totalPages = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
  // Al eliminar la última fila de la última página se retrocede una.
  const current = Math.min(page, totalPages - 1);

  const days = new Map<string, Transaction[]>();
  for (const t of sorted.slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE)) {
    const date = t.date.slice(0, 10);
    days.set(date, [...(days.get(date) ?? []), t]);
  }

  if (sorted.length === 0) {
    return <p className="py-6 text-center text-muted">No hay movimientos que mostrar.</p>;
  }

  return (
    <div className="flex flex-col gap-2">
      {Array.from(days, ([date, rows]) => (
        <div key={date}>
          <h3 className="text-sm font-semibold text-muted">{formatDayLabel(date, today)}</h3>
          <ul className="divide-y divide-line">
            {rows.map((t) => {
              const category = categories.find((c) => c.id === t.category_id);
              const open = openId === t.id;
              return (
                <li key={t.id}>
                  <button
                    type="button"
                    aria-expanded={open}
                    onClick={() => setOpenId(open ? null : t.id)}
                    className="flex w-full min-w-0 items-center gap-3.5 rounded-chip py-2 text-left hover:bg-chip"
                  >
                    <CategoryMark category={category} />
                    {/* Si el monto no deja sitio al concepto, pasa al renglón de abajo. */}
                    <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3">
                      <span className="min-w-32 flex-1">
                        {/* line-clamp ya hace del span un bloque. */}
                        <span className="line-clamp-2 font-semibold">{t.name}</span>
                        <span className="line-clamp-1 text-xs text-muted">{category?.name ?? "Sin categoría"}</span>
                      </span>
                      <span className={`ml-auto font-semibold whitespace-nowrap ${t.type === "income" ? "text-income" : ""}`}>
                        {formatSignedCurrency(t.amount, t.type)}
                      </span>
                    </span>
                    <ChevronDown size={18} aria-hidden="true" className={`shrink-0 text-muted ${open ? "rotate-180" : ""}`} />
                  </button>
                  {open && (
                    <div className="pb-4">
                      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
                        <dt className="text-muted">Concepto</dt>
                        <dd className="min-w-0">{t.name}</dd>
                        <dt className="text-muted">Fecha</dt>
                        <dd>{formatDateOnly(t.date, { day: "numeric", month: "long", year: "numeric" })}</dd>
                        <dt className="text-muted">Descripción</dt>
                        <dd className="min-w-0">{t.description || "—"}</dd>
                      </dl>
                      {(onEdit || onDelete) && (
                        <div className="mt-3 flex flex-wrap gap-2">
                          {onEdit && (
                            <Button variant="secondary" icon={<Pencil size={16} />} onClick={() => onEdit(t)}>Editar</Button>
                          )}
                          {onDelete && (
                            <Button variant="ghost" className="text-danger!" icon={<Trash2 size={16} />} onClick={() => onDelete(t)}>Eliminar</Button>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ))}

      {totalPages > 1 && (
        <nav aria-label="Páginas del historial" className="mt-2 flex items-center justify-center gap-3">
          <Button variant="secondary" aria-label="Página anterior" disabled={current === 0} onClick={() => setPage(current - 1)}>
            <ChevronLeft size={18} aria-hidden="true" />
          </Button>
          <span className="text-sm text-muted">{current + 1} de {totalPages}</span>
          <Button variant="secondary" aria-label="Página siguiente" disabled={current === totalPages - 1} onClick={() => setPage(current + 1)}>
            <ChevronRight size={18} aria-hidden="true" />
          </Button>
        </nav>
      )}
    </div>
  );
}
