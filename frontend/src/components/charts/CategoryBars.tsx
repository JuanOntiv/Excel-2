import { useState } from "react";
import { formatCurrencyShort } from "../../utils/date";
import type { Category, Transaction } from "../../types";
import { CategoryMark } from "../categories/CategoryMark";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";

interface CategoryBarsProps {
  transactions: Transaction[];
  categories: Category[];
  title: string;
  /** Categorías visibles antes de «Ver todas». */
  limit?: number;
}

export function CategoryBars({ transactions, categories, title, limit = 6 }: CategoryBarsProps) {
  const [expanded, setExpanded] = useState(false);
  const totals = new Map<string, number>();
  for (const t of transactions) totals.set(t.category_id, (totals.get(t.category_id) ?? 0) + t.amount);
  const sorted = Array.from(totals).sort((a, b) => b[1] - a[1]);
  const visible = expanded ? sorted : sorted.slice(0, limit);

  return (
    <Card>
      <h2 className="text-[1.3125rem] leading-tight font-bold">{title}</h2>
      {sorted.length === 0 ? (
        <p className="mt-4 text-sm text-muted">Sin movimientos en este periodo.</p>
      ) : (
        <ul className="mt-5 flex flex-col gap-4">
          {visible.map(([categoryId, total]) => {
            const category = categories.find((c) => c.id === categoryId);
            return (
              <li key={categoryId} className="flex items-center gap-3.5">
                <CategoryMark category={category} size={38} />
                <div className="min-w-0 flex-1">
                  <div className="mb-1.5 flex items-baseline justify-between gap-2.5">
                    <span className="min-w-0 font-semibold">{category?.name ?? "Sin categoría"}</span>
                    <span className="whitespace-nowrap">{formatCurrencyShort(total)}</span>
                  </div>
                  <div aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-track">
                    <div className="h-full rounded-full bg-ink dark:bg-(--series-out)" style={{ width: `${(total / sorted[0][1]) * 100}%` }} />
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {sorted.length > limit && (
        <Button variant="ghost" className="mt-3" aria-expanded={expanded} onClick={() => setExpanded((e) => !e)}>
          {expanded ? "Ver menos" : `Ver todas (${sorted.length})`}
        </Button>
      )}
    </Card>
  );
}
