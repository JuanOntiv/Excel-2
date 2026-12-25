import { formatCurrencyShort, PERIOD_COMPARISON_LABEL } from "../../utils/date";
import type { Period } from "../../utils/date";
import type { Transaction } from "../../types";

export const toCents = (amount: number) => Math.round(amount * 100) / 100;
export const money = (amount: number) => (amount < 0 ? "−" : "") + formatCurrencyShort(Math.abs(amount));

/** "+25% vs. mes anterior"; sin base de comparación no dice nada. */
export function change(current: number, previous: number | undefined, period: Period): string | undefined {
  if (!previous) return undefined;
  const pct = Math.round(((current - previous) / Math.abs(previous)) * 100);
  return `${pct > 0 ? "+" : pct < 0 ? "−" : ""}${Math.abs(pct)}% vs. ${PERIOD_COMPARISON_LABEL[period]}`;
}

/** Nº de meses que abarcan los movimientos (para el promedio mensual). */
export function monthsSpanned(transactions: Transaction[]): number {
  if (transactions.length === 0) return 1;
  const months = transactions.map((t) => Number(t.date.slice(0, 4)) * 12 + Number(t.date.slice(5, 7)));
  return Math.max(...months) - Math.min(...months) + 1;
}

export function largest(transactions: Transaction[]): Transaction | null {
  return transactions.reduce<Transaction | null>((max, t) => (!max || t.amount > max.amount ? t : max), null);
}
