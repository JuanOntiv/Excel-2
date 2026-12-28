import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import MockAdapter from "axios-mock-adapter";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apiClient } from "../src/api/client";
import { NewMovementProvider } from "../src/context/NewMovementContext";
import Recurring from "../src/pages/Recurring";
import { useCategoriesStore } from "../src/store/categoriesStore";
import { useGoalsStore } from "../src/store/goalsStore";
import { upcomingPayments } from "../src/store/monthSelectors";
import { useRecurringStore } from "../src/store/recurringStore";
import { useTransactionsStore } from "../src/store/transactionsStore";
import { useWalletsStore } from "../src/store/walletsStore";
import type { Category, RecurringTransaction, Transaction } from "../src/types";
import { formatCurrency } from "../src/utils/date";
import { selectOption } from "./selectOption";

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
const confirm = vi.hoisted(() => vi.fn());
vi.mock("../src/context/ThemeContextValue", () => ({ useTheme: () => ({ theme: "light", toggleTheme: vi.fn() }) }));
vi.mock("../src/context/ToastContextValue", () => ({ useToast: () => ({ toast }) }));
vi.mock("../src/context/ConfirmContextValue", () => ({ useConfirm: () => confirm }));
vi.mock("../src/components/notifications/NotificationBell", () => ({ NotificationBell: () => null }));

const rec = (name: string, patch: Partial<RecurringTransaction> = {}): RecurringTransaction => ({
  id: name, user_id: "u", name, description: null, amount: 100, type: "expense", frequency: "Monthly",
  start_date: "2026-11-15", next_execution: "2026-12-15", last_executed: null, status: "active",
  auto_execute: true, category_id: "casa", is_active: true,
  created_at: "2026-11-01T00:00:00", updated_at: "2026-11-01T00:00:00", ...patch,
});
const category = (id: string, name: string, patch: Partial<Category> = {}): Category => ({
  id, user_id: null, name, type: "expense", is_active: true, is_hidden: false, color: null,
  created_at: "", updated_at: "", ...patch,
});
const future: Transaction = {
  id: "t", user_id: "u", name: "Seguro", description: null, amount: 50, type: "expense",
  date: "2026-12-20T00:00:00", category_id: "casa", wallet_id: null, wallet_ids: [], is_active: true,
  created_at: "", updated_at: "",
};

let mock: MockAdapter;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 10, 21));
  mock = new MockAdapter(apiClient, { onNoMatch: "throwException" });
  mock.onGet("/transactions/").reply(200, []);
  mock.onGet("/goals/").reply(200, []);
  useCategoriesStore.setState({
    items: [category("casa", "Vivienda"), category("sueldo", "Salario", { type: "income" })],
    status: "ready",
  });
  useWalletsStore.setState({ items: [], status: "ready", error: null });
  useTransactionsStore.setState({ items: [], status: "ready", error: null });
});

afterEach(() => {
  vi.useRealTimers();
  mock.restore();
  vi.clearAllMocks();
  useRecurringStore.getState().reset();
  useTransactionsStore.getState().reset();
  useGoalsStore.getState().reset();
  useCategoriesStore.getState().reset();
  useWalletsStore.getState().reset();
});

function show(items: RecurringTransaction[]) {
  useRecurringStore.setState({ items, status: "ready", error: null });
  render(
    <MemoryRouter initialEntries={["/recurring"]}>
      <NewMovementProvider>
        <Recurring />
      </NewMovementProvider>
    </MemoryRouter>,
  );
  return userEvent.setup();
}

const section = (name: string) => screen.getByRole("heading", { name }).closest("section")!;
const group = (name: string) => screen.getByRole("list", { name });

describe("por confirmar", () => {
  const due = rec("Gimnasio", { auto_execute: false, next_execution: "2026-12-05" });

  it.each([["Confirmar", false], ["Omitir", true]])("«%s» resuelve la fecha mostrada", async (label, skip) => {
    confirm.mockResolvedValue(true);
    mock.onPost("/recurring-transactions/Gimnasio/resolve-pending").reply(200, { ...due, next_execution: "2027-01-05" });
    const user = show([due]);
    expect(within(section("Por confirmar")).getByText(/5\/12\/2026/)).toBeInTheDocument();
    await user.click(within(section("Por confirmar")).getByRole("button", { name: `${label} Gimnasio` }));
    await waitFor(() => expect(mock.history.post).toHaveLength(1));
    expect(JSON.parse(mock.history.post[0].data)).toEqual({ due_date: "2026-12-05", skip });
    expect(confirm).toHaveBeenCalledWith(expect.objectContaining({ confirmLabel: label }));
  });

  it("si la fecha ya no vale, vuelve a leer las recurrencias y avisa", async () => {
    confirm.mockResolvedValue(true);
    mock.onPost("/recurring-transactions/Gimnasio/resolve-pending").reply(409, {});
    mock.onGet("/recurring-transactions/").reply(200, []);
    const user = show([due]);
    await user.click(screen.getByRole("button", { name: "Confirmar Gimnasio" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(mock.history.get.filter((r) => r.url === "/recurring-transactions/")).toHaveLength(1);
    expect(screen.queryByText("Gimnasio")).not.toBeInTheDocument();
  });

  it("con más de cinco pendientes las reparte en páginas", async () => {
    const user = show(Array.from({ length: 6 }, (_, i) => rec(`Pago ${i + 1}`, { auto_execute: false, next_execution: "2026-12-05" })));
    const card = within(section("Por confirmar"));
    expect(card.getAllByRole("listitem")).toHaveLength(5);
    await user.click(card.getByRole("button", { name: "Página siguiente" }));
    expect(card.getAllByRole("listitem")).toHaveLength(1);
    expect(card.getByText("2 de 2")).toBeInTheDocument();
  });

  it("sin pendientes no aparece", () => {
    show([rec("Renta")]);
    expect(screen.queryByRole("heading", { name: "Por confirmar" })).not.toBeInTheDocument();
  });
});

describe("lo que falta este mes", () => {
  const items = [
    rec("Súper", { frequency: "Weekly", next_execution: "2026-12-11" }),
    rec("Pausada", { status: "paused" }),
    rec("Nómina", { type: "income", category_id: "sueldo" }),
  ];

  it("el total coincide con los pagos próximos", () => {
    useTransactionsStore.setState({ items: [future], status: "ready" });
    show(items);
    const total = upcomingPayments(items, [future], "2026-12-10").reduce((sum, p) => sum + p.amount, 0);
    expect(total).toBe(350);
    const card = within(section("Lo que falta este mes"));
    expect(card.getByTestId("upcoming-total")).toHaveTextContent(formatCurrency(total));
    expect(card.getAllByRole("listitem")).toHaveLength(4);
  });

  it("con más de cinco pagos los reparte en páginas y el total sigue siendo de todos", async () => {
    const user = show(Array.from({ length: 6 }, (_, i) => rec(`Pago ${i + 1}`)));
    const card = within(section("Lo que falta este mes"));
    expect(card.getAllByRole("listitem")).toHaveLength(5);
    await user.click(card.getByRole("button", { name: "Página siguiente" }));
    expect(card.getAllByRole("listitem")).toHaveLength(1);
    expect(card.getByTestId("upcoming-total")).toHaveTextContent(formatCurrency(600));
  });

  it("no muestra un total con los movimientos a medio cargar", () => {
    useTransactionsStore.setState({ items: [], status: "partial" });
    show(items);
    expect(screen.queryByTestId("upcoming-total")).not.toBeInTheDocument();
    expect(screen.getByRole("status", { name: "Cargando lo que falta" })).toBeInTheDocument();
  });
});

describe("todas", () => {
  it("agrupa por estado y ofrece las acciones de cada uno", () => {
    show([rec("Renta"), rec("Luz", { status: "paused" }), rec("Viejo", { status: "cancelled" })]);
    expect(within(group("Activas")).getByText("Renta")).toBeInTheDocument();
    expect(within(group("Pausadas")).getByText("Luz")).toBeInTheDocument();
    expect(within(group("Canceladas")).getByText("Viejo")).toBeInTheDocument();
    for (const name of ["Registrar ahora", "Editar", "Pausar", "Cancelar"]) {
      expect(within(group("Activas")).getByRole("button", { name: `${name} Renta` })).toBeInTheDocument();
    }
    expect(within(group("Pausadas")).getByRole("button", { name: "Reanudar Luz" })).toBeInTheDocument();
    expect(within(group("Pausadas")).getByRole("button", { name: "Cancelar Luz" })).toBeInTheDocument();
    expect(within(group("Canceladas")).queryByRole("button")).not.toBeInTheDocument();
  });

  it("con muchas recurrencias las reparte en páginas, sin perder el orden por estado", async () => {
    const active = Array.from({ length: 10 }, (_, i) => rec(`Pago ${i + 1}`));
    const user = show([rec("Vieja", { status: "paused" }), ...active]);
    const todas = within(section("Todas"));
    expect(within(group("Activas")).getAllByRole("listitem")).toHaveLength(10);
    expect(screen.queryByRole("list", { name: "Pausadas" })).not.toBeInTheDocument();
    expect(todas.getByRole("button", { name: "Página anterior" })).toBeDisabled();

    await user.click(todas.getByRole("button", { name: "Página siguiente" }));
    expect(within(group("Pausadas")).getByText("Vieja")).toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "Activas" })).not.toBeInTheDocument();
    expect(todas.getByRole("button", { name: "Página siguiente" })).toBeDisabled();

    // Si la última página se queda vacía, se vuelve a la anterior.
    act(() => useRecurringStore.setState({ items: active }));
    expect(within(group("Activas")).getAllByRole("listitem")).toHaveLength(10);
    expect(todas.queryByRole("button", { name: "Página siguiente" })).not.toBeInTheDocument();
  });

  it("dice si se registra sola o pide confirmación", () => {
    show([rec("Renta"), rec("Luz", { auto_execute: false })]);
    expect(within(group("Activas")).getByText("Se registra sola")).toBeInTheDocument();
    expect(within(group("Activas")).getByText("Pide confirmación")).toBeInTheDocument();
  });

  it("«Registrar ahora» confirma con su verbo y refresca los movimientos", async () => {
    confirm.mockResolvedValue(true);
    mock.onPost("/recurring-transactions/Renta/execute").reply(200, rec("Renta", { next_execution: "2027-01-15" }));
    const user = show([rec("Renta")]);
    await user.click(screen.getByRole("button", { name: "Registrar ahora Renta" }));
    await waitFor(() => expect(mock.history.get.map((r) => r.url)).toEqual(expect.arrayContaining(["/transactions/", "/goals/"])));
    expect(confirm).toHaveBeenCalledWith(expect.objectContaining({ confirmLabel: "Registrar ahora" }));
  });

  it("al editar, tipo, frecuencia y fecha de inicio están bloqueados", async () => {
    const user = show([rec("Renta")]);
    await user.click(screen.getByRole("button", { name: "Editar Renta" }));
    const dialog = within(screen.getByRole("dialog", { name: "Editar recurrencia" }));
    expect(dialog.getByRole("button", { name: "Salió" })).toBeDisabled();
    expect(dialog.getByRole("button", { name: "Entró" })).toBeDisabled();
    expect(dialog.getByLabelText("Frecuencia")).toBeDisabled();
    expect(dialog.getByLabelText("Fecha de inicio")).toBeDisabled();
  });

  it("al cambiar de tipo no se envía la categoría del otro", async () => {
    mock.onPost("/recurring-transactions/").reply(201, rec("Pago"));
    const user = show([]);
    await user.click(screen.getByRole("button", { name: "Nueva recurrencia" }));
    await user.type(screen.getByLabelText("Concepto"), "Pago");
    await user.type(screen.getByLabelText("Monto"), "10");
    await selectOption(user, "Categoría", "Vivienda");
    await user.click(screen.getByRole("button", { name: "Entró" }));
    await user.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(mock.history.post).toHaveLength(1));
    expect(JSON.parse(mock.history.post[0].data)).toMatchObject({ type: "income", category_id: "sueldo" });
  });

  it("sin fecha de inicio no guarda y la pide", async () => {
    const user = show([]);
    await user.click(screen.getByRole("button", { name: "Nueva recurrencia" }));
    await user.type(screen.getByLabelText("Concepto"), "Pago");
    await user.type(screen.getByLabelText("Monto"), "10");
    await user.clear(screen.getByLabelText("Fecha de inicio"));
    await user.click(screen.getByRole("button", { name: "Guardar" }));
    expect(screen.getByText("Selecciona una fecha.")).toBeInTheDocument();
    expect(screen.getByLabelText("Fecha de inicio")).toHaveFocus();
    expect(mock.history.post).toHaveLength(0);
  });

  it("editar conserva una categoría oculta", async () => {
    useCategoriesStore.setState({ items: [category("otra", "Comida"), category("casa", "Vivienda", { is_hidden: true })] });
    const user = show([rec("Renta")]);
    await user.click(screen.getByRole("button", { name: "Editar Renta" }));
    expect(screen.getByLabelText("Categoría")).toHaveValue("casa");
  });

  it("con la categoría borrada pide elegir otra y no guarda hasta entonces", async () => {
    useCategoriesStore.setState({ items: [category("otra", "Comida")] });
    mock.onPatch("/recurring-transactions/Renta").reply(200, rec("Renta", { category_id: "otra" }));
    const user = show([rec("Renta")]);
    await user.click(screen.getByRole("button", { name: "Editar Renta" }));
    expect(screen.getByLabelText("Categoría")).toHaveValue("");
    expect(screen.getByText("La categoría de esta recurrencia ya no existe. Elige otra.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Guardar" }));
    expect(mock.history.patch).toHaveLength(0);
    await selectOption(user, "Categoría", "Comida");
    await user.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(mock.history.patch).toHaveLength(1));
    expect(JSON.parse(mock.history.patch[0].data).category_id).toBe("otra");
  });

  it("sin la lista de categorías aún no la da por borrada", async () => {
    useCategoriesStore.setState({ items: [], status: "loading" });
    const user = show([rec("Renta")]);
    await user.click(screen.getByRole("button", { name: "Editar Renta" }));
    expect(screen.getByLabelText("Categoría")).toHaveValue("casa");
    expect(screen.queryByText(/ya no existe/)).not.toBeInTheDocument();
  });

  it("tiene las pestañas y los botones del título", () => {
    show([]);
    expect(screen.getByRole("group", { name: "Secciones de movimientos" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Nuevo movimiento" })).toBeInTheDocument();
  });
});
