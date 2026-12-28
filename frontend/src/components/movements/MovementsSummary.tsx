import { summarize } from "../../store/selectors";
import { formatDateOnly } from "../../utils/date";
import type { Period } from "../../utils/date";
import type { Transaction, TransactionType } from "../../types";
import { Figure } from "./Figure";
import { change, largest, money, monthsSpanned, toCents } from "./summary";

interface MovementsSummaryProps {
  type: TransactionType | "all";
  period: Period;
  inPeriod: Transaction[];
  previous: Transaction[] | null;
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
    const highest = largest(inPeriod);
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
