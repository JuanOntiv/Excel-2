import { renderHook } from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vitest";
import { useMonthOverview } from "../src/hooks/useMonthOverview";
import {
  advanceDate,
  dailyExpenses,
  expensesByCategory,
  monthEnd,
  monthRange,
  spendable,
  upcomingPayments,
  weeklyExpenses,
} from "../src/store/monthSelectors";
import { useRecurringStore } from "../src/store/recurringStore";
import { useTransactionsStore } from "../src/store/transactionsStore";
import type { RecurringTransaction, Transaction } from "../src/types";

let seq = 0;
function tx(over: Partial<Transaction> = {}): Transaction {
  return {
    id: `t${++seq}`, user_id: "u", name: "Movimiento", description: null, amount: 100, type: "expense",
    date: "2026-12-10", category_id: "c", wallet_id: null, wallet_ids: [], is_active: true,
    created_at: "2026-12-01T00:00:00", updated_at: "2026-12-01T00:00:00", ...over,
  };
}

function rec(over: Partial<RecurringTransaction> = {}): RecurringTransaction {
  return {
    id: `r${++seq}`, user_id: "u", name: "Pago", description: null, amount: 100, type: "expense",
    frequency: "Monthly", start_date: "2026-01-01", next_execution: "2026-12-26", last_executed: null,
    status: "active", auto_execute: true, category_id: "c", is_active: true,
    created_at: "2026-01-01T00:00:00", updated_at: "2026-01-01T00:00:00", ...over,
  };
}

const today = "2026-12-24";

describe("fechas", () => {
  test("el mes va del día 1 a hoy", () => {
    expect(monthRange(today)).toEqual({ start_date: "2026-12-01", end_date: today });
  });

  test.each([
    ["2026-12-24", "2026-12-31"], ["2027-02-10", "2027-02-28"], ["2028-02-10", "2028-02-29"], ["2026-11-01", "2026-11-30"],
  ])("monthEnd %s", (from, to) => expect(monthEnd(from)).toBe(to));

  test.each([
    ["Daily", "2026-12-24", "2026-12-25"], ["Weekly", "2026-12-24", "2026-12-31"], ["Biweekly", "2026-12-24", "2027-01-07"],
    ["Monthly", "2027-01-31", "2027-02-28"], ["Monthly", "2028-01-31", "2028-02-29"], ["Monthly", "2026-12-24", "2027-01-24"],
    ["Yearly", "2027-12-24", "2028-12-23"],
  ] as const)("advanceDate %s %s", (f, from, to) => expect(advanceDate(from, f)).toBe(to));
});

describe("pagos que vienen", () => {
  test("ejemplo aprobado", () => {
    const txs = [tx({ type: "income", amount: 26160, date: "2026-12-15" }), tx({ amount: 13260, date: "2026-12-20" })];
    const pays = upcomingPayments([rec({ amount: 599, next_execution: "2026-12-26" }), rec({ amount: 3881, next_execution: "2026-12-28" })], txs, today);
    expect(spendable(txs, pays, today)).toEqual({ balance: 12900, upcoming: 4480, available: 8420, daysLeft: 8, perDay: 1052.5 });
  });

  test("diaria: cuenta cada vez que falta en el mes, con ids únicos", () => {
    const pays = upcomingPayments([rec({ frequency: "Daily", next_execution: today })], [], today);
    expect(pays).toHaveLength(8);
    expect(new Set(pays.map((p) => p.id)).size).toBe(8);
    expect(pays[0]).toMatchObject({ name: "Pago", amount: 100, date: today, source: "recurring" });
  });

  test("semanal: el 24 y el 31", () => {
    const pays = upcomingPayments([rec({ frequency: "Weekly", next_execution: today })], [], today);
    expect(pays.map((p) => p.date)).toEqual(["2026-12-24", "2026-12-31"]);
  });

  test("diaria con un año de atraso: cuenta todas y termina", () => {
    const pays = upcomingPayments([rec({ frequency: "Daily", next_execution: "2025-12-24" })], [], today);
    expect(pays).toHaveLength(373);
  });

  test("vencida sin confirmar: una vez, con su fecha original", () => {
    const pays = upcomingPayments([rec({ next_execution: "2026-12-20", auto_execute: false })], [], today);
    expect(pays.map((p) => p.date)).toEqual(["2026-12-20"]);
  });

  test("mensual atrasada desde un día 31: arrastra el día recortado, como el servidor", () => {
    const pays = upcomingPayments([rec({ next_execution: "2027-01-31" })], [], "2027-03-10");
    expect(pays.map((p) => p.date)).toEqual(["2027-01-31", "2027-02-28", "2027-03-28"]);
  });

  test.each([
    { status: "paused" as const }, { status: "cancelled" as const }, { is_active: false }, { type: "income" as const },
  ])("no cuenta %o", (over) => {
    expect(upcomingPayments([rec(over)], [], today)).toEqual([]);
  });

  test("una recurrencia del mes siguiente no cuenta", () => {
    expect(upcomingPayments([rec({ next_execution: "2027-01-02" })], [], today)).toEqual([]);
  });

  test("movimientos futuros: solo los gastos de este mes, y no tocan el saldo", () => {
    const txs = [
      tx({ type: "income", amount: 1000, date: "2026-12-01T00:00:00" }),
      tx({ id: "futuro", name: "Seguro", amount: 200, date: "2026-12-30T00:00:00" }),
      tx({ type: "income", amount: 5000, date: "2026-12-30T00:00:00" }),
      tx({ amount: 700, date: "2027-01-02T00:00:00" }),
    ];
    const pays = upcomingPayments([], txs, today);
    expect(pays).toEqual([{ id: "futuro", name: "Seguro", amount: 200, date: "2026-12-30", source: "transaction" }]);
    expect(spendable(txs, pays, today)).toMatchObject({ balance: 1000, upcoming: 200, available: 800 });
  });

  test("un gasto de hoy está en el saldo y no en lo que viene", () => {
    const txs = [tx({ amount: 50, date: "2026-12-24T23:00:00" })];
    expect(upcomingPayments([], txs, today)).toEqual([]);
    expect(spendable(txs, [], today).balance).toBe(-50);
  });

  test("ordena por fecha mezclando orígenes", () => {
    const pays = upcomingPayments([rec({ next_execution: "2026-12-29" })], [tx({ date: "2026-12-27" })], today);
    expect(pays.map((p) => p.date)).toEqual(["2026-12-27", "2026-12-29"]);
  });
});

describe("puedes gastar", () => {
  const income = (amount: number) => tx({ type: "income", amount, date: "2026-12-01" });

  test("disponible negativo: sin monto por día", () => {
    const txs = [income(100)];
    const pays = upcomingPayments([rec({ amount: 150 })], txs, today);
    expect(spendable(txs, pays, today)).toMatchObject({ available: -50, perDay: null });
  });

  test("disponible cero: cero por día", () => {
    const txs = [income(100)];
    const pays = upcomingPayments([rec({ amount: 100 })], txs, today);
    expect(spendable(txs, pays, today)).toMatchObject({ available: 0, perDay: 0 });
  });

  test("el último día queda un día", () => {
    expect(spendable([income(100)], [], "2026-12-31")).toMatchObject({ daysLeft: 1, perDay: 100 });
  });

  test("redondea las sumas a centavos", () => {
    const txs = [tx({ amount: 0.1 }), tx({ amount: 0.2 }), tx({ amount: 0.1, date: "2026-12-30" }), tx({ amount: 0.2, date: "2026-12-30" })];
    const result = spendable(txs, upcomingPayments([], txs, today), today);
    expect(result).toMatchObject({ balance: -0.3, upcoming: 0.3, available: -0.6 });
  });

  test("el monto por día nunca promete un centavo de más", () => {
    expect(spendable([income(100)], [], today).perDay).toBe(12.5);
    expect(spendable([income(100)], [], "2026-12-29").perDay).toBe(33.33);
    expect(spendable([income(200)], [], "2026-12-29").perDay).toBe(66.66);
  });
});

describe("gráficas del mes", () => {
  const txs = [
    tx({ amount: 0.1, date: "2026-12-01T10:00:00", category_id: "a" }),
    tx({ amount: 0.2, date: "2026-12-01", category_id: "a" }),
    tx({ amount: 5, date: "2026-12-08", category_id: "b" }),
    tx({ amount: 7, date: "2026-12-24", category_id: "a" }),
    tx({ amount: 99, date: "2026-12-30" }),
    tx({ amount: 99, date: "2026-11-30" }),
    tx({ amount: 99, type: "income", date: "2026-12-02" }),
  ];

  test("un elemento por día hasta hoy, con ceros", () => {
    const days = dailyExpenses(txs, today);
    expect(days).toHaveLength(24);
    expect(days[0]).toEqual({ date: "2026-12-01", total: 0.3 });
    expect(days[1]).toEqual({ date: "2026-12-02", total: 0 });
    expect(days[23]).toEqual({ date: "2026-12-24", total: 7 });
  });

  test("por semana del mes", () => {
    expect(weeklyExpenses(txs, today)).toEqual([
      { label: "1–7", total: 0.3 }, { label: "8–14", total: 5 }, { label: "15–21", total: 0 },
      { label: "22–28", total: 7 }, { label: "29–31", total: 0 },
    ]);
  });

  test("la última semana depende del largo del mes", () => {
    expect(weeklyExpenses([], "2027-02-10")).toHaveLength(4);
    expect(weeklyExpenses([], "2028-02-10")[4].label).toBe("29");
  });

  test("por categoría, solo gastos, de mayor a menor", () => {
    expect(expensesByCategory(txs.slice(0, 4).concat(tx({ type: "income", amount: 50 })))).toEqual([
      { categoryId: "a", total: 7.3 }, { categoryId: "b", total: 5 },
    ]);
  });
});

describe("useMonthOverview", () => {
  const originalTimezone = process.env.TZ;

  afterEach(() => {
    vi.useRealTimers();
    useTransactionsStore.setState(useTransactionsStore.getInitialState(), true);
    useRecurringStore.setState(useRecurringStore.getInitialState(), true);
    if (originalTimezone === undefined) delete process.env.TZ;
    else process.env.TZ = originalTimezone;
  });

  function load(items: Transaction[], recurring: RecurringTransaction[] = []) {
    useTransactionsStore.setState({ items, status: "ready" });
    useRecurringStore.setState({ items: recurring, status: "ready" });
  }

  // 21:17 del 23 de diciembre en Ciudad de México: en UTC ya es día 24.
  function mexicoAtNight() {
    process.env.TZ = "America/Mexico_City";
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-24T03:17:00Z") });
  }

  test("usa el día local y arma el resumen del mes", () => {
    mexicoAtNight();
    const incomes = [10, 50, 20, 40, 30].map((amount, i) => tx({ id: `i${amount}`, type: "income", amount, date: `2026-12-0${i + 1}` }));
    load(
      [tx({ id: "manana", amount: 8, date: "2026-12-24" }), tx({ id: "hoy", amount: 5, date: "2026-12-23" }), ...incomes,
        tx({ id: "nov", type: "income", amount: 1000, date: "2026-11-15" })],
      [rec({ amount: 2, next_execution: "2026-12-28" })],
    );
    const { result } = renderHook(() => useMonthOverview());
    const data = result.current.data!;
    expect(result.current.status).toBe("ready");
    expect(data.today).toBe("2026-12-23");
    expect(data).toMatchObject({ hasTransactions: true, income: 150, expenses: 5 });
    expect(data.spendable).toEqual({ balance: 1145, upcoming: 10, available: 1135, daysLeft: 9, perDay: 126.11 });
    expect(data.payments.map((p) => p.date)).toEqual(["2026-12-24", "2026-12-28"]);
    expect(data.topIncome.map((t) => t.amount)).toEqual([50, 40, 30, 20]);
    expect(data.days).toHaveLength(23);
    expect(data.weeks[3].total).toBe(5);
    expect(data.categories).toEqual([{ categoryId: "c", total: 5 }]);
    expect(data.recent.map((t) => t.id)).toEqual(["hoy", "i30", "i40", "i20"]);
  });

  test("cuenta nueva", () => {
    load([]);
    const { result } = renderHook(() => useMonthOverview());
    expect(result.current.data).toMatchObject({ hasTransactions: false, income: 0, expenses: 0, recent: [] });
  });

  test.each([
    ["partial", "ready"], ["loading", "ready"], ["idle", "ready"], ["ready", "loading"], ["ready", "idle"],
  ] as const)("sin totales con transacciones %s y recurrentes %s", (transactions, recurring) => {
    useTransactionsStore.setState({ items: [tx()], status: transactions });
    useRecurringStore.setState({ status: recurring });
    const { result } = renderHook(() => useMonthOverview());
    expect(result.current).toMatchObject({ status: "loading", data: null, error: null });
  });

  test("error de cualquiera, y retry refresca solo el que falló", () => {
    const refreshTransactions = vi.fn(async () => {});
    const refreshRecurring = vi.fn(async () => {});
    useTransactionsStore.setState({ status: "partial", refresh: refreshTransactions });
    useRecurringStore.setState({ status: "error", error: "Falló", refresh: refreshRecurring });
    const { result } = renderHook(() => useMonthOverview());
    expect(result.current).toMatchObject({ status: "error", data: null, error: "Falló" });
    result.current.retry();
    expect(refreshRecurring).toHaveBeenCalledOnce();
    expect(refreshTransactions).not.toHaveBeenCalled();
  });

  test("error de transacciones", () => {
    useTransactionsStore.setState({ status: "error", error: "Sin red" });
    useRecurringStore.setState({ status: "ready" });
    const { result } = renderHook(() => useMonthOverview());
    expect(result.current).toMatchObject({ status: "error", data: null, error: "Sin red" });
  });
});
