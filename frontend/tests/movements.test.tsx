import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import MockAdapter from "axios-mock-adapter";
import { MemoryRouter, useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apiClient } from "../src/api/client";
import { exportTransactions } from "../src/api/transactions";
import Movements from "../src/pages/Movements";
import { NewMovementProvider } from "../src/context/NewMovementContext";
import { useCategoriesStore } from "../src/store/categoriesStore";
import { useGoalsStore } from "../src/store/goalsStore";
import { useTransactionsStore } from "../src/store/transactionsStore";
import { useWalletsStore } from "../src/store/walletsStore";
import type { Category, Transaction, TransactionType, Wallet } from "../src/types";
import { selectOption } from "./selectOption";

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
const confirm = vi.hoisted(() => vi.fn());
vi.mock("../src/context/ThemeContextValue", () => ({ useTheme: () => ({ theme: "light", toggleTheme: vi.fn() }) }));
vi.mock("../src/context/ToastContextValue", () => ({ useToast: () => ({ toast }) }));
vi.mock("../src/context/ConfirmContextValue", () => ({ useConfirm: () => confirm }));
vi.mock("../src/components/notifications/NotificationBell", () => ({ NotificationBell: () => null }));
vi.mock("../src/components/charts/TimeBarChart", () => ({ TimeBarChart: () => null }));
vi.mock("../src/api/transactions", async (original) => ({
  ...(await original<typeof import("../src/api/transactions")>()),
  exportTransactions: vi.fn(),
}));

const stamp = { is_active: true, created_at: "2026-01-01", updated_at: "2026-01-01" };
const category = (id: string, name: string, type: TransactionType): Category => ({ ...stamp, id, user_id: null, name, type, is_hidden: false, color: null });
const wallet = (id: string, name: string, is_default = false): Wallet => ({ ...stamp, id, user_id: "u", name, description: null, is_default });
const movement = (id: string, name: string, type: TransactionType, amount: number, date: string, category_id: string, wallet_ids: string[] = []): Transaction => ({ ...stamp, id, user_id: "u", name, description: null, amount, type, date: `${date}T00:00:00`, category_id, wallet_id: null, wallet_ids });

const categories = [category("food", "Comida", "expense"), category("pay", "Salario", "income")];
const wallets = [wallet("general", "General", true), wallet("trip", "Viaje")];
const items = [
  movement("1", "Taxi", "expense", 135, "2026-12-24", "food", ["trip"]),
  movement("2", "Cena", "expense", 365, "2026-12-24", "food"),
  movement("3", "Aguinaldo", "income", 9500, "2026-12-18", "pay"),
  movement("4", "Regalo viejo", "expense", 1000, "2026-03-05", "food"),
];
const originalRemove = useTransactionsStore.getState().remove;
let mock: MockAdapter;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 24, 21));
  mock = new MockAdapter(apiClient, { onNoMatch: "throwException" });
  useCategoriesStore.setState({ items: categories, status: "ready" });
  useWalletsStore.setState({ items: wallets, status: "ready" });
  useTransactionsStore.setState({ items, status: "ready", error: null });
  vi.spyOn(useGoalsStore.getState(), "revalidate").mockResolvedValue();
});

afterEach(() => {
  vi.useRealTimers();
  // No usar unstubAllGlobals: quitaría también el storage de setup.ts.
  vi.stubGlobal("matchMedia", undefined);
  mock.restore();
  vi.restoreAllMocks();
  vi.clearAllMocks();
  localStorage.clear();
  useTransactionsStore.setState({ remove: originalRemove });
  useTransactionsStore.getState().reset();
  useCategoriesStore.getState().reset();
  useWalletsStore.getState().reset();
});

function Where() {
  const { search } = useLocation();
  return <output data-testid="search">{search}</output>;
}

function show(path = "/movements") {
  render(
    <MemoryRouter initialEntries={[path]}>
      <NewMovementProvider>
        <Movements />
        <Where />
      </NewMovementProvider>
    </MemoryRouter>,
  );
  return userEvent.setup();
}

const history = () => screen.getByRole("heading", { name: "Todo tu historial" }).closest("section")!;
const summary = () => screen.getByRole("group", { name: "Resumen del periodo" });
const figure = (heading: string) => within(summary()).getByRole("heading", { name: heading }).closest("section")!;

describe("movimientos", () => {
  it("Todo muestra ingresos y gastos; Entró cambia la URL y oculta los gastos", async () => {
    const user = show();
    expect(within(history()).getByText("Taxi")).toBeInTheDocument();
    expect(within(history()).getByText("Aguinaldo")).toBeInTheDocument();
    expect(figure("Entró")).toHaveTextContent("$9,500");
    expect(figure("Salió")).toHaveTextContent("$500");
    expect(figure("Diferencia")).toHaveTextContent("$9,000");

    await user.click(screen.getByRole("button", { name: "Entró" }));
    expect(screen.getByTestId("search")).toHaveTextContent("?type=income");
    expect(within(history()).queryByText("Taxi")).not.toBeInTheDocument();
    expect(within(history()).getByText("Aguinaldo")).toBeInTheDocument();
    expect(figure("Total")).toHaveTextContent("$9,500");
    expect(figure("Movimiento mayor")).toHaveTextContent("Aguinaldo");
    expect(figure("Promedio mensual")).toHaveTextContent("$9,500");
  });

  it("cambiar el periodo cambia el resumen y no el historial", async () => {
    const user = show("/movements?type=expense");
    expect(figure("Total")).toHaveTextContent("$500");
    await selectOption(user, "Periodo", "1 año");
    expect(figure("Total")).toHaveTextContent("$1,500");
    await selectOption(user, "Periodo", "Semana");
    expect(figure("Total")).toHaveTextContent("$500");
    expect(within(history()).getByText("Regalo viejo")).toBeInTheDocument();
  });

  it("«Limpiar filtros» borra también una fecha mal escrita", async () => {
    const user = show();
    await user.click(screen.getByRole("button", { name: /Más filtros/ }));
    await user.type(screen.getByLabelText("Desde"), "31/02/2026");
    await user.type(screen.getByLabelText("Buscar"), "Taxi");
    await user.click(screen.getByRole("button", { name: "Limpiar filtros" }));
    expect(screen.getByLabelText("Desde")).toHaveValue("");
    expect(screen.queryByText("Escribe la fecha como dd/mm/aaaa.")).not.toBeInTheDocument();
  });

  it("agrupa por día y firma los montos", () => {
    show();
    expect(within(history()).getAllByRole("heading", { name: "Hoy" })).toHaveLength(1);
    const today = within(history()).getByRole("heading", { name: "Hoy" }).parentElement!;
    expect(within(today).getByText("Taxi")).toBeInTheDocument();
    expect(within(today).getByText("Cena")).toBeInTheDocument();
    expect(within(history()).getByText("+$9,500.00")).toBeInTheDocument();
    expect(within(history()).getByText("−$135.00")).toBeInTheDocument();
  });

  it("pagina el historial de 20 en 20", async () => {
    const many = Array.from({ length: 25 }, (_, i) => movement(`m${i}`, `Gasto ${i + 1}.`, "expense", 10, "2026-12-01", "food"));
    useTransactionsStore.setState({ items: many });
    const user = show();
    expect(within(history()).getAllByRole("listitem")).toHaveLength(20);
    await user.click(screen.getByRole("button", { name: "Página siguiente" }));
    expect(within(history()).getAllByRole("listitem")).toHaveLength(5);
  });

  it("una cartera recordada que ya no existe vuelve a General", async () => {
    localStorage.setItem("transactionsWalletId", "borrada");
    show();
    await waitFor(() => expect(localStorage.getItem("transactionsWalletId")).toBeNull());
    expect(screen.getByLabelText("Cartera")).toHaveTextContent("General");
    expect(within(history()).getByText("Cena")).toBeInTheDocument();
  });

  it("no descarta la cartera recordada con una lista incompleta", () => {
    localStorage.setItem("transactionsWalletId", "trip");
    useWalletsStore.setState({ items: [wallet("new", "Recién creada")], status: "error" });
    show();
    expect(localStorage.getItem("transactionsWalletId")).toBe("trip");
    expect(screen.getByLabelText("Cartera")).toHaveValue("trip");
  });

  it("descarga con tipo Todo sin enviar type", async () => {
    const user = show();
    await user.click(screen.getByRole("button", { name: "Descargar" }));
    await user.click(screen.getByRole("button", { name: "CSV" }));
    expect(exportTransactions).toHaveBeenCalledWith({ format: "csv", start_date: "2026-11-24", end_date: "2026-12-24", category_id: undefined, wallet_id: undefined });
    expect(vi.mocked(exportTransactions).mock.calls[0][0]).not.toHaveProperty("type");
  });

  it("descarga con tipo, cartera, categoría y periodo elegidos", async () => {
    const user = show("/movements?type=expense");
    await selectOption(user, "Cartera", "Viaje");
    await selectOption(user, "Categoría", "Comida");
    await user.click(screen.getByRole("button", { name: "Descargar" }));
    await user.click(screen.getByRole("button", { name: "Excel" }));
    expect(exportTransactions).toHaveBeenCalledWith({ format: "xlsx", type: "expense", start_date: "2026-11-24", end_date: "2026-12-24", category_id: "food", wallet_id: "trip" });
  });

  it("las filas no meten párrafos dentro del botón", () => {
    show();
    expect(within(history()).getByRole("button", { name: /Taxi/ }).querySelector("p")).toBeNull();
  });

  it("mientras descarga el botón lo anuncia", async () => {
    vi.mocked(exportTransactions).mockReturnValueOnce(new Promise(() => {}));
    const user = show();
    const announcer = screen.getByRole("button", { name: "Descargar" }).parentElement!.querySelector('[role="status"]')!;
    expect(announcer).toBeEmptyDOMElement();
    await user.click(screen.getByRole("button", { name: "Descargar" }));
    await user.click(screen.getByRole("button", { name: "CSV" }));
    expect(screen.getByRole("button", { name: "Descargando..." })).toBeDisabled();
    expect(announcer).toHaveTextContent("Descargando...");
  });

  it("eliminar pide confirmación y cancelar no elimina", async () => {
    const remove = vi.fn().mockResolvedValue(undefined);
    useTransactionsStore.setState({ remove });
    confirm.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    const user = show();
    await user.click(within(history()).getByRole("button", { name: /Taxi/ }));
    await user.click(screen.getByRole("button", { name: "Eliminar" }));
    expect(confirm).toHaveBeenCalledWith(expect.objectContaining({ confirmLabel: "Eliminar", tone: "danger" }));
    expect(remove).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Eliminar" }));
    expect(remove).toHaveBeenCalledWith("1");
  });

  it("en carga parcial no muestra totales", () => {
    useTransactionsStore.setState({ status: "partial" });
    show();
    expect(screen.getByRole("status", { name: "Cargando tus movimientos" })).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Resumen del periodo" })).not.toBeInTheDocument();
    expect(document.body).not.toHaveTextContent("$");
  });

  it("si la carga falla ofrece reintentar", () => {
    useTransactionsStore.setState({ status: "error", error: "No se pudieron cargar las transacciones." });
    show();
    expect(screen.getByRole("button", { name: "Reintentar" })).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent("$");
  });

  it("en móvil los filtros van en una ventana y el botón cuenta los activos", async () => {
    vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} }));
    const user = show();
    expect(screen.queryByLabelText("Buscar")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Filtros" }));
    const dialog = screen.getByRole("dialog", { name: "Filtros" });
    await user.type(within(dialog).getByLabelText("Buscar"), "tax");
    await user.click(within(dialog).getByRole("button", { name: "Ver 1 resultado" }));
    expect(screen.getByRole("button", { name: "Filtros (1)" })).toBeInTheDocument();
    expect(within(history()).queryByText("Cena")).not.toBeInTheDocument();
  });

  it("abre creación y edición desde la vista compartida y actualiza el historial", async () => {
    const created = { ...movement("tx", "Compra", "expense", 100, "2026-12-24", "food") };
    useTransactionsStore.setState({ items: [] });
    mock.onPost("/transactions/").reply(201, created);
    mock.onPatch("/transactions/tx").reply(200, { ...created, name: "Compra corregida" });
    const user = show();
    await user.click(screen.getAllByRole("button", { name: "Nuevo movimiento" })[0]);
    await user.type(screen.getByLabelText("Concepto"), "Compra");
    await user.type(screen.getByLabelText("Monto"), "100");
    await user.click(screen.getByRole("button", { name: "Guardar" }));
    await user.click(await within(history()).findByRole("button", { name: /Compra/ }));
    await user.click(screen.getByRole("button", { name: "Editar" }));
    await user.clear(screen.getByLabelText("Concepto"));
    await user.type(screen.getByLabelText("Concepto"), "Compra corregida");
    await user.click(screen.getByRole("button", { name: "Guardar" }));
    expect(await within(history()).findByText("Compra corregida", { selector: "span" })).toBeInTheDocument();
    expect(mock.history.post).toHaveLength(1);
    expect(mock.history.patch).toHaveLength(1);
  });
});
