import { summarize } from "../../store/selectors";
import { formatCurrencyShort, formatDateOnly, PERIOD_COMPARISON_LABEL } from "../../utils/date";
import type { Period } from "../../utils/date";
import type { Transaction, TransactionType } from "../../types";
import { BigFigure } from "../home/BigFigure";
import { Card } from "../ui/Card";

interface MovementsSummaryProps {
  type: TransactionType | "all";
  period: Period;
  inPeriod: Transaction[];
  previous: Transaction[] | null;
}

const toCents = (amount: number) => Math.round(amount * 100) / 100;
const money = (amount: number) => (amount < 0 ? "−" : "") + formatCurrencyShort(Math.abs(amount));

/** "+25% vs. mes anterior"; sin base de comparación no dice nada. */
function change(current: number, previous: number | undefined, period: Period): string | undefined {
  if (!previous) return undefined;
  const pct = Math.round(((current - previous) / Math.abs(previous)) * 100);
  return `${pct > 0 ? "+" : pct < 0 ? "−" : ""}${Math.abs(pct)}% vs. ${PERIOD_COMPARISON_LABEL[period]}`;
}

/** Nº de meses que abarcan los movimientos (para el promedio mensual). */
function monthsSpanned(transactions: Transaction[]): number {
  if (transactions.length === 0) return 1;
  const months = transactions.map((t) => Number(t.date.slice(0, 4)) * 12 + Number(t.date.slice(5, 7)));
  return Math.max(...months) - Math.min(...months) + 1;
}

function Figure({ title, value, caption, wide }: { title: string; value: string; caption?: string; wide?: boolean }) {
  return (
    <Card className={wide ? "col-span-2 md:col-span-1" : ""}>
      <h2 className="text-lg font-bold">{title}</h2>
      <div className="mt-2 mb-1.5">
        <BigFigure text={value} max="clamp(1.8125rem,3.4vw,2.75rem)" />
      </div>
      {caption && <p className="text-sm text-muted">{caption}</p>}
    </Card>
  );
}

export function MovementsSummary({ type, period, inPeriod, previous }: MovementsSummaryProps) {
  const current = summarize(inPeriod);
  const before = previous ? summarize(previous) : null;
  let figures;

  if (type === "all") {
    figures = (
      <>
        <Figure title="Entró" value={money(current.total_income)} caption={change(current.total_income, before?.total_income, period)} />
        <Figure title="Salió" value={money(current.total_expenses)} caption={change(current.total_expenses, before?.total_expenses, period)} />
        <Figure title="Diferencia" value={money(current.balance)} caption={change(current.balance, before?.balance, period)} wide />
      </>
    );
  } else {
    const total = type === "income" ? current.total_income : current.total_expenses;
    const previousTotal = type === "income" ? before?.total_income : before?.total_expenses;
    const average = toCents(total / monthsSpanned(inPeriod));
    const previousAverage = previous && previousTotal !== undefined ? previousTotal / monthsSpanned(previous) : undefined;
    const highest = inPeriod.reduce<Transaction | null>((max, t) => (!max || t.amount > max.amount ? t : max), null);
    figures = (
      <>
        <Figure title="Total" value={money(total)} caption={change(total, previousTotal, period)} wide />
        <Figure
          title="Movimiento mayor"
          value={highest ? money(highest.amount) : "—"}
          caption={highest ? `${highest.name} · ${formatDateOnly(highest.date)}` : undefined}
        />
        <Figure title="Promedio mensual" value={money(average)} caption={change(average, previousAverage, period)} />
      </>
    );
  }

  return (
    <div role="group" aria-label="Resumen del periodo" className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4">
      {figures}
    </div>
  );
}
