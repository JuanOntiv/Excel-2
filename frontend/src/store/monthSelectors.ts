// Cálculos del inicio. Todo son funciones puras: "hoy" llega como argumento
// (YYYY-MM-DD, día local) y las fechas de la API se cortan a 10 caracteres.
import { byPeriod, summarize } from "./selectors";
import { formatDateKey, parseDateOnly } from "../utils/date";
import type { PeriodRange } from "../utils/date";
import type { GoalProgress, RecurringFrequency, RecurringTransaction, Transaction } from "../types";

export interface UpcomingPayment {
  id: string; // en recurrentes es "id:fecha", porque una puede repetirse en el mes
  name: string;
  amount: number;
  date: string;
  source: "recurring" | "transaction";
}

export interface Spendable {
  balance: number;
  upcoming: number;
  available: number;
  daysLeft: number;
  perDay: number | null;
}

function toCents(amount: number): number {
  return Math.round(amount * 100) / 100;
}

const day = (value: string) => value.slice(0, 10);

export function monthRange(today: string): PeriodRange {
  return { start_date: `${today.slice(0, 7)}-01`, end_date: today };
}

export function monthEnd(today: string): string {
  const date = parseDateOnly(today);
  return formatDateKey(new Date(date.getFullYear(), date.getMonth() + 1, 0));
}

// Réplica de _advance_date (backend/app/services/recurring_transactions.py).
const DAYS_BY_FREQUENCY: Record<Exclude<RecurringFrequency, "Monthly">, number> = {
  Daily: 1,
  Weekly: 7,
  Biweekly: 14,
  Yearly: 365, // como el servidor: en año bisiesto se adelanta un día
};

export function advanceDate(date: string, frequency: RecurringFrequency): string {
  const current = parseDateOnly(date);
  const year = current.getFullYear();
  const month = current.getMonth();
  if (frequency === "Monthly") {
    const lastDay = new Date(year, month + 2, 0).getDate();
    return formatDateKey(new Date(year, month + 1, Math.min(current.getDate(), lastDay)));
  }
  return formatDateKey(new Date(year, month, current.getDate() + DAYS_BY_FREQUENCY[frequency]));
}

/**
 * Gastos que faltan por salir hasta fin de mes, ordenados por fecha: todas las
 * fechas de cada recurrencia activa desde next_execution (incluidas las
 * atrasadas) y los gastos ya anotados con fecha futura.
 */
export function upcomingPayments(
  recurring: RecurringTransaction[],
  transactions: Transaction[],
  today: string
): UpcomingPayment[] {
  const end = monthEnd(today);
  const payments: UpcomingPayment[] = [];

  for (const r of recurring) {
    if (!r.is_active || r.status !== "active" || r.type !== "expense") continue;
    for (let date = day(r.next_execution); date <= end; date = advanceDate(date, r.frequency)) {
      payments.push({ id: `${r.id}:${date}`, name: r.name, amount: r.amount, date, source: "recurring" });
    }
  }

  for (const t of transactions) {
    const date = day(t.date);
    if (t.type === "expense" && date > today && date <= end) {
      payments.push({ id: t.id, name: t.name, amount: t.amount, date, source: "transaction" });
    }
  }

  return payments.sort((a, b) => a.date.localeCompare(b.date));
}

/** Lo anotado hasta hoy: un saldo no cuenta fechas futuras. */
export function upToDay(transactions: Transaction[], today: string): Transaction[] {
  return transactions.filter((t) => day(t.date) <= today);
}

export function spendable(transactions: Transaction[], payments: UpcomingPayment[], today: string): Spendable {
  const { balance } = summarize(upToDay(transactions, today));
  const upcoming = toCents(payments.reduce((sum, p) => sum + p.amount, 0));
  const available = toCents(balance - upcoming);
  const daysLeft = Number(monthEnd(today).slice(8)) - Number(today.slice(8, 10)) + 1;
  // Hacia abajo y en centavos enteros: redondear hacia arriba prometería de más.
  const perDay = available < 0 ? null : Math.floor(Math.round(available * 100) / daysLeft) / 100;
  return { balance, upcoming, available, daysLeft, perDay };
}

function monthExpenses(transactions: Transaction[], today: string): Transaction[] {
  return byPeriod(transactions, monthRange(today)).filter((t) => t.type === "expense");
}

export function dailyExpenses(transactions: Transaction[], today: string): { date: string; total: number }[] {
  const totals = Array.from({ length: Number(today.slice(8, 10)) }, () => 0);
  for (const t of monthExpenses(transactions, today)) totals[Number(t.date.slice(8, 10)) - 1] += t.amount;
  return totals.map((total, i) => ({
    date: `${today.slice(0, 7)}-${String(i + 1).padStart(2, "0")}`,
    total: toCents(total),
  }));
}

export function weeklyExpenses(transactions: Transaction[], today: string): { label: string; total: number }[] {
  const lastDay = Number(monthEnd(today).slice(8));
  const totals = Array.from({ length: Math.ceil(lastDay / 7) }, () => 0);
  for (const t of monthExpenses(transactions, today)) {
    totals[Math.floor((Number(t.date.slice(8, 10)) - 1) / 7)] += t.amount;
  }
  return totals.map((total, i) => {
    const first = i * 7 + 1;
    const last = Math.min(first + 6, lastDay);
    return { label: first === last ? `${first}` : `${first}–${last}`, total: toCents(total) };
  });
}

export function expensesByCategory(transactions: Transaction[]): { categoryId: string; total: number }[] {
  const totals = new Map<string, number>();
  for (const t of transactions) {
    if (t.type === "expense") totals.set(t.category_id, (totals.get(t.category_id) ?? 0) + t.amount);
  }
  return Array.from(totals, ([categoryId, total]) => ({ categoryId, total: toCents(total) })).sort(
    (a, b) => b.total - a.total
  );
}

/** La meta activa que termina antes. */
export function nearestGoal(goals: GoalProgress[]): GoalProgress | null {
  const active = goals.filter((g) => g.is_active && g.status === "active");
  return active.sort((a, b) => a.end_date.localeCompare(b.end_date))[0] ?? null;
}
