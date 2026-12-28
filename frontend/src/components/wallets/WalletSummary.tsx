import { summarize } from "../../store/selectors";
import { formatDateOnly } from "../../utils/date";
import type { Period } from "../../utils/date";
import type { Transaction, TransactionType } from "../../types";
import { BigFigure } from "../home/BigFigure";
import { Card } from "../ui/Card";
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

  const highest = (t: Transaction | null) => ({
    value: t ? money(t.amount) : "—",
    note: t ? `${t.name} · ${formatDateOnly(t.date)}` : undefined,
  });
  const details: { title: string; value: string; note?: string }[] = [
    { title: "Movimientos", value: String(current.count), note: change(current.count, before?.count, period) },
    { title: "Mayor ingreso", ...highest(income.highest) },
    { title: "Mayor gasto", ...highest(expense.highest) },
    { title: "Entra al mes, en promedio", value: money(income.average), note: change(income.average, income.previousAverage, period) },
    { title: "Sale al mes, en promedio", value: money(expense.average), note: change(expense.average, expense.previousAverage, period) },
  ];
  const balanceNote = change(current.balance, before?.balance, period);

  return (
    <div role="group" aria-label="Resumen del periodo" className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4">
      <Card tone="hero" className="col-span-2">
        <h2 className="text-lg font-bold">Saldo del periodo</h2>
        <div className="mt-2 mb-1.5">
          <BigFigure text={money(current.balance)} max="clamp(2.5rem,4.4vw,3.5rem)" />
        </div>
        {balanceNote && <p className="text-sm text-white/75">{balanceNote}</p>}
      </Card>
      <Figure title="Entró" value={money(income.total)} caption={change(income.total, income.previousTotal, period)} />
      <Figure title="Salió" value={money(expense.total)} caption={change(expense.total, expense.previousTotal, period)} />
      <Card className="col-span-full">
        <dl className="grid gap-x-6 gap-y-3 text-sm md:grid-cols-3 lg:grid-cols-5">
          {details.map(({ title, value, note }) => (
            <div key={title} className="flex items-baseline justify-between gap-x-3 md:block">
              <dt className="text-muted">{title}</dt>
              <dd className="text-right md:text-left">
                <span className="text-base font-bold">{value}</span>
                {note && <span className="block text-xs text-muted">{note}</span>}
              </dd>
            </div>
          ))}
        </dl>
      </Card>
    </div>
  );
}
