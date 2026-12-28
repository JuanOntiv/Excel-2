import { UpcomingCard } from "../src/components/home/UpcomingCard";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CategoryMark } from "../src/components/categories/CategoryMark";
import Dashboard from "../src/pages/Dashboard";
import { NewMovementProvider } from "../src/context/NewMovementContext";
import { useCategoriesStore } from "../src/store/categoriesStore";
import { useGoalsStore } from "../src/store/goalsStore";
import { nearestGoal } from "../src/store/monthSelectors";
import { useRecurringStore } from "../src/store/recurringStore";
import { useTransactionsStore } from "../src/store/transactionsStore";
import { categoryIcon } from "../src/utils/categoryIcon";
import type { Category, GoalProgress, RecurringTransaction, Transaction, TransactionType } from "../src/types";

vi.mock("../src/components/notifications/NotificationBell", () => ({ NotificationBell: () => null }));

vi.mock("../src/context/ThemeContextValue", () => ({ useTheme: () => ({ theme: "light", toggleTheme: vi.fn() }) }));
vi.mock("../src/context/ToastContextValue", () => ({ useToast: () => ({ toast: { success: vi.fn(), error: vi.fn() } }) }));

const stamp = { is_active: true, created_at: "2026-01-01", updated_at: "2026-01-01" };
const category = (id: string, name: string, user_id: string | null = null): Category => ({ ...stamp, id, user_id, name, type: "expense", is_hidden: false, color: null });
const movement = (name: string, type: TransactionType, amount: number, date: string, category_id = "food"): Transaction => ({ ...stamp, id: name, user_id: "u", name, description: null, amount, type, date: `${date}T00:00:00`, category_id, wallet_id: null, wallet_ids: [] });
const payment = (name: string, amount: number, next: string): RecurringTransaction => ({ ...stamp, id: name, user_id: "u", name, description: null, amount, type: "expense", frequency: "Monthly", start_date: next, next_execution: next, last_executed: null, status: "active", auto_execute: false, category_id: "food" });
const goal = (name: string, end_date: string, extra: Partial<GoalProgress> = {}): GoalProgress => ({ ...stamp, id: name, user_id: "u", name, description: null, goal_type: "savings", target_amount: 5000, start_date: "2026-01-01", end_date, wallet_id: null, category_id: null, status: "active", current_amount: 3500, remaining: 1500, percentage: 70, is_on_track: false, can_close: false, ...extra });

// Saldo 12,900 (5,160 de noviembre + 21,000 − 13,260) y 4,480 por pagar.
const example = [
  movement("Súper para la cena", "expense", 1240, "2026-12-24"),
  movement("Taxi", "expense", 135, "2026-12-24"),
  movement("Regalo de mamá", "expense", 10025, "2026-12-23"),
  movement("Cena del 19", "expense", 1860, "2026-12-19"),
  movement("Aguinaldo", "income", 9500, "2026-12-18"),
  movement("Nómina", "income", 11500, "2026-12-15"),
  movement("Ahorro de noviembre", "income", 5160, "2026-11-30"),
];

function load({
  transactions = example,
  recurring = [payment("Internet", 599, "2026-12-26"), payment("Renta", 3881, "2026-12-28")],
  goals = [goal("Viaje a Oaxaca", "2027-03-01")],
  status = "ready" as "ready" | "partial" | "error",
} = {}) {
  useTransactionsStore.setState({ items: transactions, status, error: status === "error" ? "No se pudieron cargar las transacciones." : null });
  useRecurringStore.setState({ items: recurring, status: "ready" });
  useGoalsStore.setState({ items: goals, status: "ready" });
  useCategoriesStore.setState({ items: [category("food", "Comida")], status: "ready" });
}

const show = () => render(<MemoryRouter><NewMovementProvider><Dashboard /></NewMovementProvider></MemoryRouter>);
const card = (heading: string) => screen.getByRole("heading", { name: heading }).closest("section")!;
const originalRefresh = useTransactionsStore.getState().refresh;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 24, 21));
});

afterEach(() => {
  vi.useRealTimers();
  useTransactionsStore.setState({ refresh: originalRefresh });
  useTransactionsStore.getState().reset();
  useRecurringStore.getState().reset();
  useGoalsStore.getState().reset();
  useCategoriesStore.getState().reset();
});

describe("inicio", () => {
  it.each([
    ["con movimientos", example, 1],
    ["sin movimientos", [], 2],
  ])("%s, «Nuevo movimiento» abre el formulario", async (_name, transactions, buttons) => {
    load({ transactions });
    show();
    const all = screen.getAllByRole("button", { name: "Nuevo movimiento" });
    expect(all).toHaveLength(buttons);
    await userEvent.click(all[all.length - 1]);
    expect(screen.getByRole("dialog", { name: "Nuevo movimiento" })).toBeInTheDocument();
  });

  it("responde cuánto se puede gastar", () => {
    load();
    show();
    expect(screen.getByRole("heading", { level: 1, name: "Tu dinero, a tu ritmo" })).toBeInTheDocument();
    expect(screen.getByText("Jueves 24 de diciembre")).toBeInTheDocument();
    const hero = within(card("Puedes gastar"));
    expect(hero.getByText("$8,420")).toBeInTheDocument();
    expect(hero.getByText("Tienes $12,900")).toBeInTheDocument();
    expect(hero.getByText("Por pagar $4,480")).toBeInTheDocument();
    expect(hero.getByText(/\$1,052\.50 al día/)).toBeInTheDocument();
  });

  it("resume lo que entró, salió, lo último, la meta y lo que viene", () => {
    load();
    show();
    expect(within(card("Entró")).getByText("$21,000")).toBeInTheDocument();
    expect(card("Entró")).toHaveTextContent("Nómina $11,500 y Aguinaldo $9,500");
    expect(within(card("Salió")).getByText("$13,260")).toBeInTheDocument();
    expect(within(card("Salió")).getByText("La semana del 22 fue la más cara")).toBeInTheDocument();
    expect(within(card("Lo último")).getByText("−$1,240.00")).toBeInTheDocument();
    expect(within(card("Lo último")).getByText("−$10,025.00")).toBeInTheDocument();
    expect(within(card("Lo último")).getByText("Ayer, comida")).toBeInTheDocument();
    expect(within(card("Lo último")).getByRole("link", { name: "Ver todo" })).toHaveAttribute("href", "/movements");
    expect(within(card("¿A dónde se fue?")).getByText("$13,260")).toBeInTheDocument();
    expect(within(card("Viaje a Oaxaca")).getByText("70%")).toBeInTheDocument();
    expect(within(card("Viaje a Oaxaca")).getByText("Te faltan $1,500")).toBeInTheDocument();
    expect(within(card("Viaje a Oaxaca")).getByText("$3,500 de $5,000")).toBeInTheDocument();
    expect(within(card("Lo que viene")).getByText("Sábado 26, Internet")).toBeInTheDocument();
    expect(within(card("Lo que viene")).getByText("$3,881")).toBeInTheDocument();
  });

  it("un pago que se repite cuenta una vez, con su total", () => {
    const pay = (id: string, name: string, amount: number, date: string) => ({ id, name, amount, date, source: "recurring" as const });
    render(
      <MemoryRouter>
        <UpcomingCard today="2026-12-25" payments={[pay("a:2026-12-26", "Café", 65, "2026-12-26"),
          pay("a:2026-12-27", "Café", 65, "2026-12-27"), pay("b:2026-12-29", "Gimnasio", 250, "2026-12-29")]} />
      </MemoryRouter>,
    );
    expect(card("Lo que viene")).toHaveTextContent("Sábado 26, Café (2 pagos)$130Martes 29, Gimnasio$250");
  });

  it("el enlace a Metas mide al menos 44 px", () => {
    load();
    show();
    expect(screen.getByRole("link", { name: "Viaje a Oaxaca" })).toHaveClass("min-h-11");
  });

  it("el DOM sigue el orden de móvil", () => {
    load();
    show();
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual([
      "Puedes gastar", "Entró", "Salió", "Lo que viene", "Lo último", "El ritmo de tu mes", "Viaje a Oaxaca", "¿A dónde se fue?",
    ]);
  });

  it("avisa cuando el saldo no alcanza", () => {
    load({ transactions: [movement("Ingreso", "income", 3980, "2026-12-01")] });
    show();
    expect(card("Puedes gastar")).toHaveTextContent("Te faltan $500 para cubrir tus pagos");
    expect(card("Puedes gastar")).not.toHaveTextContent("al día");
  });

  it("sin pagos pendientes, un saldo negativo se explica como gasto de más", () => {
    load({ transactions: [movement("Gasto", "expense", 500, "2026-12-01")], recurring: [] });
    show();
    expect(card("Puedes gastar")).toHaveTextContent("Gastaste $500 más de lo que tienes");
    expect(card("Puedes gastar")).not.toHaveTextContent("cubrir tus pagos");
  });

  it("con carga parcial muestra una silueta y ningún total", () => {
    load({ status: "partial" });
    show();
    expect(screen.getByRole("status")).toBeInTheDocument();
    expect(screen.queryByText(/^[+−-]?\$/)).not.toBeInTheDocument();
  });

  it("con error permite reintentar", async () => {
    load({ status: "error" });
    const refresh = vi.fn(async () => {});
    useTransactionsStore.setState({ refresh });
    show();
    expect(screen.queryByText(/^[+−-]?\$/)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("invita a empezar en una cuenta sin movimientos", () => {
    load({ transactions: [], recurring: [], goals: [] });
    show();
    expect(screen.getByText("Anota tu primer movimiento")).toBeInTheDocument();
    const hrefs = screen.getAllByRole("link").map((a) => a.getAttribute("href"));
    expect(hrefs).toContain("/recurring");
    expect(hrefs).toContain("/goals");
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
  });

  it("conserva el lugar de la meta y de los pagos cuando no hay", () => {
    load({ recurring: [], goals: [] });
    show();
    expect(screen.getByText("Ponle nombre a tu ahorro")).toBeInTheDocument();
    expect(screen.getByText("Nada por pagar este mes")).toBeInTheDocument();
  });

  it("no invita a crear una meta mientras las metas no cargan", () => {
    load();
    useGoalsStore.setState({ items: [], status: "error" });
    show();
    expect(screen.queryByText("Ponle nombre a tu ahorro")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reintentar" })).toBeInTheDocument();
  });

  it("Lo último muestra movimientos de meses anteriores", () => {
    load({ transactions: [movement("Compra vieja", "expense", 80, "2026-10-03"), movement("Venta", "income", 300, "2025-11-02")] });
    show();
    expect(within(card("Lo último")).getByText("Compra vieja")).toBeInTheDocument();
    expect(within(card("Lo último")).getByText("3 de octubre, comida")).toBeInTheDocument();
    expect(within(card("Lo último")).getByText("+$300.00")).toHaveClass("text-income");
    expect(within(card("Lo último")).getByText("2 de noviembre de 2025, comida")).toBeInTheDocument();
  });

  it("describe la gráfica de ritmo", () => {
    load();
    show();
    const chart = screen.getByRole("img", { name: /Gasto por día/ });
    expect(chart).toHaveAccessibleName("Gasto por día, del 1 al 24 de diciembre; hoy llevas $1,375; el más alto fue el 23 con $10,025");
    expect(chart.children).toHaveLength(24);
    expect(chart.lastElementChild).toHaveClass("bg-gold");
    expect(chart.querySelectorAll(".bg-chart")).toHaveLength(2);
    expect(screen.getByText("Hoy, 24")).toBeInTheDocument();
  });
});

describe("categorías", () => {
  it("solo las de Finsy tienen icono", () => {
    expect(categoryIcon(category("a", "Comida"))).not.toBeNull();
    expect(categoryIcon(category("a", "Comida", "u"))).toBeNull();
    expect(categoryIcon(category("a", "Mascotas"))).toBeNull();
  });

  it("sin icono muestra la inicial sobre el color de la categoría", () => {
    const { container } = render(<CategoryMark category={{ ...category("a", "mascotas", "u"), color: "#123456" }} />);
    expect(container).toHaveTextContent("M");
    expect(container.firstChild).toHaveStyle({ backgroundColor: "#123456", color: "#ffffff" });
  });

  it("sobre un color claro escribe en negro", () => {
    const { container } = render(<CategoryMark category={{ ...category("a", "mascotas", "u"), color: "#f59e0b" }} />);
    expect(container.firstChild).toHaveStyle({ color: "#17191c" });
  });

  it("sin categoría deja la ficha neutra", () => {
    const { container } = render(<CategoryMark />);
    expect(container.firstChild).toHaveClass("bg-chip", "text-ink");
    expect((container.firstChild as HTMLElement).style.backgroundColor).toBe("");
  });
});

describe("nearestGoal", () => {
  it("elige la activa que termina antes", () => {
    const goals = [goal("lejos", "2027-05-01"), goal("cerrada", "2027-01-01", { status: "achieved" }), goal("cerca", "2027-02-01")];
    expect(nearestGoal(goals)?.name).toBe("cerca");
    expect(nearestGoal([])).toBeNull();
  });
});
