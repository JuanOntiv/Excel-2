import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { GoalFormModal } from "../src/components/goals/GoalFormModal";
import { RecurringTable } from "../src/components/recurring/RecurringTable";
import { TransactionFormModal } from "../src/components/transactions/TransactionFormModal";
import type { GoalProgress, RecurringTransaction } from "../src/types";
import { formatDateKey, getPeriodRange, parseDateOnly } from "../src/utils/date";

const originalTimezone = process.env.TZ;

// 21:17 del 23 de diciembre en Ciudad de México: en UTC ya es día 24.
beforeEach(() => {
  process.env.TZ = "America/Mexico_City";
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-24T03:17:00Z") });
});

afterEach(() => {
  vi.useRealTimers();
  if (originalTimezone === undefined) delete process.env.TZ;
  else process.env.TZ = originalTimezone;
});

test("un movimiento nuevo propone la fecha local, no la de UTC", () => {
  render(
    <TransactionFormModal initialType="expense" categories={[]} wallets={[]} defaultWalletId={null} transaction={null} onClose={vi.fn()} onSubmit={vi.fn()} />,
  );
  expect(screen.getByLabelText("Fecha")).toHaveValue("2026-12-23");
});

test("la próxima ejecución se muestra en su mismo día", () => {
  const recurring: RecurringTransaction = {
    id: "r", user_id: "u", name: "Gimnasio", description: null, amount: 250, type: "expense",
    frequency: "weekly", start_date: "2026-12-09", next_execution: "2026-12-23", last_executed: null,
    status: "active", auto_execute: false, category_id: "c", is_active: true,
    created_at: "2026-12-09T00:00:00", updated_at: "2026-12-09T00:00:00",
  };
  render(
    <RecurringTable items={[recurring]} categories={[]} onEdit={vi.fn()} onPause={vi.fn()}
      onResume={vi.fn()} onCancel={vi.fn()} onExecuteNow={vi.fn()} />,
  );
  expect(screen.getAllByText("23/12/2026").length).toBeGreaterThan(0);
  expect(screen.queryByText("22/12/2026")).not.toBeInTheDocument();
});

test("los periodos terminan en el día local", () => {
  expect(getPeriodRange("week")).toEqual({ start_date: "2026-12-17", end_date: "2026-12-23" });
});

test.each(["America/Mexico_City", "Asia/Tokyo"])("las fechas conservan el día en %s", (timezone) => {
  process.env.TZ = timezone;
  expect(formatDateKey(parseDateOnly("2026-12-23"))).toBe("2026-12-23");
  expect(formatDateKey(parseDateOnly("2026-12-23T00:00:00"))).toBe("2026-12-23");
});

test("editar una meta conserva sus fechas", () => {
  const goal: GoalProgress = {
    id: "g", user_id: "u", name: "Ahorro", description: null, goal_type: "savings", target_amount: 100,
    start_date: "2026-12-01T00:00:00", end_date: "2026-12-31T00:00:00", wallet_id: null, category_id: null,
    status: "active", is_active: true, created_at: "2026-12-01T00:00:00", updated_at: "2026-12-01T00:00:00",
    current_amount: 0, remaining: 100, percentage: 0, is_on_track: true, can_close: false,
  };
  const { container } = render(<GoalFormModal goal={goal} onClose={vi.fn()} onSubmit={vi.fn()} />);
  const [start, end] = container.querySelectorAll('input[type="date"]');
  expect(start).toHaveValue("2026-12-01");
  expect(end).toHaveValue("2026-12-31");
});
