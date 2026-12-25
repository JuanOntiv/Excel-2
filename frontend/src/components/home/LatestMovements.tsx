import { Link } from "react-router-dom";
import { formatCurrency, formatDateKey, formatDateOnly, parseDateOnly } from "../../utils/date";
import { CategoryMark } from "../categories/CategoryMark";
import { Card } from "../ui/Card";
import type { Category, Transaction } from "../../types";

interface LatestMovementsProps {
  transactions: Transaction[];
  categories: Category[];
  today: string;
  className?: string;
}

function dayLabel(date: string, today: string): string {
  const yesterday = parseDateOnly(today);
  yesterday.setDate(yesterday.getDate() - 1);
  if (date.slice(0, 10) === today) return "Hoy";
  if (date.slice(0, 10) === formatDateKey(yesterday)) return "Ayer";
  const sameYear = date.slice(0, 4) === today.slice(0, 4);
  return formatDateOnly(date, { day: "numeric", month: "long", year: sameYear ? undefined : "numeric" });
}

export function LatestMovements({ transactions, categories, today, className = "" }: LatestMovementsProps) {
  return (
    <Card className={className}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[1.3125rem] leading-tight font-bold">Lo último</h2>
        <Link to="/movements" className="flex min-h-11 items-center text-sm font-semibold underline underline-offset-3">
          Ver todo
        </Link>
      </div>
      <ul className="divide-y divide-line">
        {transactions.map((t) => {
          const category = categories.find((c) => c.id === t.category_id);
          const income = t.type === "income";
          return (
            <li key={t.id} className="flex items-center gap-3.5 py-2.5">
              <CategoryMark category={category} />
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{t.name}</p>
                <p className="text-xs text-muted">
                  {dayLabel(t.date, today)}, {category?.name.toLowerCase() ?? (income ? "ingreso" : "gasto")}
                </p>
              </div>
              <span className={`font-semibold whitespace-nowrap ${income ? "text-income" : ""}`}>
                {(income ? "+" : "−") + formatCurrency(t.amount)}
              </span>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
