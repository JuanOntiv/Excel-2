import { summarize } from "../../store/selectors";
import { formatDateOnly } from "../../utils/date";
import type { Period } from "../../utils/date";
import type { Transaction, TransactionType } from "../../types";
import { Figure } from "../movements/Figure";
import { change, largest, money, monthsSpanned, toCents } from "../movements/summary";

interface WalletSummaryProps {
  period: Period;
  inPeriod: Transaction[];
  previous: Transaction[] | null;
}

/** Total, mayor y promedio mensual de un tipo de movimiento. */
function side(type: TransactionType, inPeriod: Transaction[], previous: Transaction[] | null) {
  const rows = inPeriod.filter((t) => t.type === type);
  const before = previous?.filter((t) => t.type === type);
  const sum = (list: Transaction[]) => toCents(list.reduce((s, t) => s + t.amount, 0));
  const total = sum(rows);
  return {
    total,
    previousTotal: before && sum(before),
    average: toCents(total / monthsSpanned(rows)),
    previousAverage: before && sum(before) / monthsSpanned(before),
    highest: largest(rows),
  };
}

export function WalletSummary({ period, inPeriod, previous }: WalletSummaryProps) {
  const current = summarize(inPeriod);
  const before = previous ? summarize(previous) : null;
  const income = side("income", inPeriod, previous);
  const expense = side("expense", inPeriod, previous);

  const highest = (title: string, t: Transaction | null) => (
    <Figure title={title} value={t ? money(t.amount) : "—"} caption={t ? `${t.name} · ${formatDateOnly(t.date)}` : undefined} />
  );

  return (
    <div role="group" aria-label="Resumen del periodo" className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4">
      <Figure title="Saldo del periodo" value={money(current.balance)} caption={change(current.balance, before?.balance, period)} />
      <Figure title="Entró" value={money(income.total)} caption={change(income.total, income.previousTotal, period)} />
      <Figure title="Salió" value={money(expense.total)} caption={change(expense.total, expense.previousTotal, period)} />
      <Figure title="Movimientos" value={String(current.count)} caption={change(current.count, before?.count, period)} />
      {highest("Mayor ingreso", income.highest)}
      {highest("Mayor gasto", expense.highest)}
      <Figure title="Promedio que entra al mes" value={money(income.average)} caption={change(income.average, income.previousAverage, period)} />
      <Figure title="Promedio que sale al mes" value={money(expense.average)} caption={change(expense.average, expense.previousAverage, period)} />
    </div>
  );
}
