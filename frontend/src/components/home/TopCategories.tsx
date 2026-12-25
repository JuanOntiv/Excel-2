import { formatCurrencyShort } from "../../utils/date";
import { CategoryMark } from "../categories/CategoryMark";
import { Card } from "../ui/Card";
import type { Category } from "../../types";

interface TopCategoriesProps {
  totals: { categoryId: string; total: number }[]; // de mayor a menor
  categories: Category[];
  className?: string;
}

export function TopCategories({ totals, categories, className = "" }: TopCategoriesProps) {
  const top = totals.slice(0, 5);
  return (
    <Card className={className}>
      <h2 className="text-[1.3125rem] leading-tight font-bold">¿A dónde se fue?</h2>
      {top.length === 0 ? (
        <p className="mt-4 text-sm text-muted">Nada ha salido este mes.</p>
      ) : (
        <ul className="mt-5 flex flex-col gap-4">
          {top.map(({ categoryId, total }) => {
            const category = categories.find((c) => c.id === categoryId);
            return (
              <li key={categoryId} className="flex items-center gap-3.5">
                <CategoryMark category={category} size={38} className="bg-hero text-white dark:bg-lime dark:text-on-accent" />
                <div className="min-w-0 flex-1">
                  <div className="mb-1.5 flex items-baseline justify-between gap-2.5">
                    <span className="min-w-0 font-semibold">{category?.name ?? "Sin categoría"}</span>
                    <span className="whitespace-nowrap">{formatCurrencyShort(total)}</span>
                  </div>
                  <div aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-track">
                    <div className="h-full rounded-full bg-ink dark:bg-lime" style={{ width: `${(total / top[0].total) * 100}%` }} />
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
