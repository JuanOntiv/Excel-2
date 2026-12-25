import { useMemo } from "react";
import {
  dailyExpenses,
  expensesByCategory,
  monthRange,
  spendable,
  upcomingPayments,
  weeklyExpenses,
} from "../store/monthSelectors";
import type { Spendable, UpcomingPayment } from "../store/monthSelectors";
import { useRecurringStore } from "../store/recurringStore";
import { byPeriod, byType, summarize } from "../store/selectors";
import { useTransactionsStore } from "../store/transactionsStore";
import { todayKey } from "../utils/date";
import type { RecurringTransaction, Transaction } from "../types";

export interface MonthOverview {
  today: string;
  hasTransactions: boolean;
  income: number;
  expenses: number;
  spendable: Spendable;
  payments: UpcomingPayment[];
  topIncome: Transaction[];
  days: { date: string; total: number }[];
  weeks: { label: string; total: number }[];
  categories: { categoryId: string; total: number }[];
  recent: Transaction[];
}

function buildOverview(
  transactions: Transaction[],
  recurring: RecurringTransaction[],
  today: string
): MonthOverview {
  const month = byPeriod(transactions, monthRange(today));
  const { total_income, total_expenses } = summarize(month);
  const payments = upcomingPayments(recurring, transactions, today);

  return {
    today,
    hasTransactions: transactions.length > 0,
    income: total_income,
    expenses: total_expenses,
    spendable: spendable(transactions, payments, today),
    payments,
    topIncome: byType(month, "income")
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 4),
    days: dailyExpenses(transactions, today),
    weeks: weeklyExpenses(transactions, today),
    categories: expensesByCategory(month),
    recent: transactions
      .filter((t) => t.date.slice(0, 10) <= today)
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 4),
  };
}

function retry() {
  const transactions = useTransactionsStore.getState();
  const recurring = useRecurringStore.getState();
  if (transactions.status === "error") transactions.refresh();
  if (recurring.status === "error") recurring.refresh();
}

// data solo existe cuando ambos stores terminaron: con una carga parcial, un
// total incompleto se ve igual que uno correcto.
export function useMonthOverview(): {
  status: "loading" | "ready" | "error";
  error: string | null;
  retry: () => void;
  data: MonthOverview | null;
} {
  const transactions = useTransactionsStore((s) => s.items);
  const transactionsStatus = useTransactionsStore((s) => s.status);
  const transactionsError = useTransactionsStore((s) => s.error);
  const recurring = useRecurringStore((s) => s.items);
  const recurringStatus = useRecurringStore((s) => s.status);
  const recurringError = useRecurringStore((s) => s.error);

  const failed = transactionsStatus === "error" || recurringStatus === "error";
  const ready = transactionsStatus === "ready" && recurringStatus === "ready";
  const today = todayKey();

  const data = useMemo(
    () => (ready ? buildOverview(transactions, recurring, today) : null),
    [ready, transactions, recurring, today]
  );

  return {
    status: failed ? "error" : ready ? "ready" : "loading",
    // El error de un store puede quedar de antes mientras se recarga.
    error: transactionsStatus === "error" ? transactionsError : recurringStatus === "error" ? recurringError : null,
    retry,
    data,
  };
}
