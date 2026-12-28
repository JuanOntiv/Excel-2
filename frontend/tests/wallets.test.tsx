import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import MockAdapter from "axios-mock-adapter";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apiClient } from "../src/api/client";
import { exportTransactions } from "../src/api/transactions";
import { describeRule } from "../src/components/wallets/describeRule";
import { NewMovementProvider } from "../src/context/NewMovementContext";
import WalletDetail from "../src/pages/WalletDetail";
import Wallets from "../src/pages/Wallets";
import { useCategoriesStore } from "../src/store/categoriesStore";
import { useTransactionsStore } from "../src/store/transactionsStore";
import { useWalletsStore } from "../src/store/walletsStore";
import type { Category, Transaction, TransactionType, Wallet, WalletRule } from "../src/types";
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
const movement = (id: string, name: string, type: TransactionType, amount: number, date: string, wallet_ids: string[] = []): Transaction => ({
  ...stamp, id, user_id: "u", name, description: null, amount, type, date: `${date}T00:00:00`, category_id: type === "income" ? "pay" : "food", wallet_id: null, wallet_ids,
});
const rule = (patch: Partial<WalletRule>): WalletRule => ({
  ...stamp, id: "r", user_id: "u", wallet_id: "viaje", rule_type: "Keyword", category_id: null, transaction_type: null, keyword: null,
  date_from: null, date_to: null, amount_from: null, amount_to: null, ...patch,
});

const categories = [category("food", "Comida", "expense"), category("pay", "Salario", "income")];
const wallets = [wallet("viaje", "Viaje"), wallet("general", "General", true)];
const items = [
  movement("1", "Taxi", "expense", 135, "2026-12-24", ["viaje"]),
  movement("2", "Cena", "expense", 365, "2026-12-23"),
  movement("3", "Aguinaldo", "income", 9500, "2026-12-18"),
  movement("4", "Reembolso", "income", 1000, "2026-03-05", ["viaje"]),
];
const originalRefresh = useTransactionsStore.getState().refresh;
const originalRemove = useWalletsStore.getState().remove;
let mock: MockAdapter;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 24, 21));
  mock = new MockAdapter(apiClient, { onNoMatch: "throwException" });
  mock.onGet("/wallet-rules/").reply(200, []);
  useCategoriesStore.setState({ items: categories, status: "ready" });
  useWalletsStore.setState({ items: wallets, status: "ready", error: null });
  useTransactionsStore.setState({ items, status: "ready", error: null });
});

afterEach(() => {
  vi.useRealTimers();
  mock.restore();
  vi.clearAllMocks();
  useTransactionsStore.setState({ refresh: originalRefresh });
  useWalletsStore.setState({ remove: originalRemove });
  useTransactionsStore.getState().reset();
  useCategoriesStore.getState().reset();
  useWalletsStore.getState().reset();
});

function show(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <NewMovementProvider>
        <Routes>
          <Route path="/wallets" element={<Wallets />} />
          <Route path="/wallets/:walletId" element={<WalletDetail />} />
        </Routes>
      </NewMovementProvider>
    </MemoryRouter>,
  );
  return userEvent.setup();
}

const card = (name: string) => screen.getByRole("heading", { name }).closest("article")!;
const figure = (name: string) =>
  within(screen.getByRole("group", { name: "Resumen del periodo" })).getByRole("heading", { name }).closest("section")!;

describe("lista de carteras", () => {
  it("el saldo no cuenta movimientos con fecha futura, pero el conteo sí", () => {
    useTransactionsStore.setState({ items: [...items, movement("5", "Hotel", "expense", 700, "2026-12-30", ["viaje"])] });
    show("/wallets");
    expect(card("Viaje")).toHaveTextContent("$865");
    expect(card("Viaje")).toHaveTextContent("3 movimientos");
    expect(card("General")).toHaveTextContent("$10,000");
  });

  it("al editar se puede borrar la descripción", async () => {
    useWalletsStore.setState({ items: [{ ...wallet("viaje", "Viaje"), description: "Playa" }] });
    mock.onPatch("/wallets/viaje").reply(200, wallet("viaje", "Viaje"));
    const user = show("/wallets");
    await user.click(screen.getByRole("button", { name: "Editar Viaje" }));
    await user.clear(screen.getByLabelText("Descripción (opcional)"));
    await user.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(mock.history.patch).toHaveLength(1));
    expect(JSON.parse(mock.history.patch[0].data)).toHaveProperty("description", "");
  });

  it("General va primero y suma todos los movimientos", () => {
    show("/wallets");
    expect(screen.getAllByRole("article")[0]).toBe(card("General"));
    expect(card("General")).toHaveTextContent("$10,000");
    expect(card("General")).toHaveTextContent("4 movimientos");
    expect(card("General")).toHaveTextContent("Entró este mes$9,500");
    expect(card("General")).toHaveTextContent("Salió este mes$500");
  });

  it("las carteras se calculan con wallet_ids", () => {
    show("/wallets");
    expect(card("Viaje")).toHaveTextContent("$865");
    expect(card("Viaje")).toHaveTextContent("Entró este mes$0");
    expect(card("Viaje")).toHaveTextContent("Salió este mes$135");
    expect(card("Viaje")).toHaveTextContent("2 movimientos");
  });

  it("explica que los saldos no se suman", () => {
    show("/wallets");
    expect(screen.getByText("Un movimiento puede estar en varias carteras, así que sus saldos no se suman")).toBeInTheDocument();
  });

  it("la tarjeta es un enlace con las acciones fuera; General no se elimina ni tiene reglas", () => {
    show("/wallets");
    const link = within(card("Viaje")).getByRole("link");
    expect(link).toHaveAttribute("href", "/wallets/viaje");
    expect(within(link).queryByRole("button")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Eliminar Viaje" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Eliminar General" })).not.toBeInTheDocument();
    expect(screen.queryByText(/reglas/i)).not.toBeInTheDocument();
    expect(mock.history.get).toHaveLength(0);
  });

  it("eliminar confirma con el verbo", async () => {
    const remove = vi.fn().mockResolvedValue(undefined);
    useWalletsStore.setState({ remove });
    confirm.mockResolvedValueOnce(true);
    const user = show("/wallets");
    await user.click(screen.getByRole("button", { name: "Eliminar Viaje" }));
    expect(confirm).toHaveBeenCalledWith(expect.objectContaining({ confirmLabel: "Eliminar", tone: "danger" }));
    expect(remove).toHaveBeenCalledWith("viaje");
  });

  it("con carga parcial no muestra totales", () => {
    useTransactionsStore.setState({ status: "partial" });
    show("/wallets");
    expect(document.body).not.toHaveTextContent("$");
    expect(screen.getAllByRole("status", { name: "Cargando saldo" }).length).toBeGreaterThan(0);
  });

  it("si fallan los movimientos ofrece reintentar", () => {
    useTransactionsStore.setState({ status: "error", error: "No se pudieron cargar las transacciones." });
    show("/wallets");
    expect(screen.getByRole("button", { name: "Reintentar" })).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent("$");
  });
});

describe("detalle de cartera", () => {
  it("suma en Viaje un movimiento asignado solo por wallet_ids y ofrece reglas", async () => {
    const user = show("/wallets/viaje");
    expect(figure("Salió")).toHaveTextContent("$135");
    expect(figure("Entró")).toHaveTextContent("$0");
    expect(figure("Saldo del periodo")).toHaveTextContent("−$135");
    const summary = screen.getByRole("group", { name: "Resumen del periodo" });
    expect(summary).toHaveTextContent("Movimientos1");
    expect(summary).toHaveTextContent("Mayor gasto$135Taxi");
    expect(screen.queryByText("Cena")).not.toBeInTheDocument();
    expect(screen.getByText("Reembolso")).toBeInTheDocument();
    expect(await screen.findByText("Aún no hay reglas")).toBeInTheDocument();
    await selectOption(user, "Periodo", "1 año");
    expect(figure("Entró")).toHaveTextContent("$1,000");
  });

  it("General incluye todo y no tiene reglas", () => {
    show("/wallets/general");
    expect(figure("Saldo del periodo")).toHaveTextContent("$9,000");
    expect(screen.queryByRole("heading", { name: "Reglas" })).not.toBeInTheDocument();
    expect(mock.history.get).toHaveLength(0);
  });

  it("descarga con la cartera y el periodo elegidos", async () => {
    const user = show("/wallets/viaje");
    await user.click(screen.getByRole("button", { name: "Descargar" }));
    await user.click(screen.getByRole("button", { name: "CSV" }));
    expect(exportTransactions).toHaveBeenCalledWith({ format: "csv", start_date: "2026-11-24", end_date: "2026-12-24", category_id: undefined, wallet_id: "viaje" });
  });

  it("crear, editar o eliminar una regla vuelve a cargar los movimientos", async () => {
    const refresh = vi.fn().mockResolvedValue(undefined);
    useTransactionsStore.setState({ refresh });
    const netflix = rule({ keyword: "Netflix" });
    mock.onGet("/wallet-rules/").reply(200, [netflix]);
    mock.onPost("/wallet-rules/").reply(201, netflix);
    mock.onPatch("/wallet-rules/r").reply(200, netflix);
    mock.onDelete("/wallet-rules/r").reply(204);
    confirm.mockResolvedValue(true);
    const user = show("/wallets/viaje");
    const sentence = 'Si el concepto dice "Netflix", va aquí';
    expect(await screen.findByText(sentence)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Nueva regla" }));
    await user.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
    expect(JSON.parse(mock.history.post[0].data)).toEqual({ rule_type: "Category", category_id: "food", wallet_id: "viaje" });

    await user.click(await screen.findByRole("button", { name: `Editar regla: ${sentence}` }));
    expect(screen.getByLabelText("Tipo de regla")).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(2));

    await user.click(await screen.findByRole("button", { name: `Eliminar regla: ${sentence}` }));
    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(3));
    expect(confirm).toHaveBeenCalledWith(expect.objectContaining({ confirmLabel: "Eliminar", tone: "danger" }));
  });

  it("una fecha mal escrita en una regla dice cómo escribirla", async () => {
    const user = userEvent.setup();
    show("/wallets/viaje");
    await user.click(await screen.findByRole("button", { name: "Nueva regla" }));
    await selectOption(user, "Tipo de regla", "Fechas");

    await user.type(screen.getByLabelText("Desde"), "31022026");
    await user.click(screen.getByRole("button", { name: "Guardar" }));

    expect(screen.getByLabelText("Desde")).toHaveAccessibleDescription("Escribe la fecha como dd/mm/aaaa.");
    expect(screen.getByLabelText("Desde")).toHaveFocus();
    expect(screen.getByLabelText("Hasta")).toHaveAccessibleDescription("Selecciona una fecha.");
    expect(screen.queryByText("Completa ambas fechas.")).not.toBeInTheDocument();

    // Al cambiar de tipo y volver, los campos vacíos no arrastran el aviso.
    await selectOption(user, "Tipo de regla", "Monto");
    await selectOption(user, "Tipo de regla", "Fechas");
    await user.click(screen.getByRole("button", { name: "Guardar" }));
    expect(screen.getByLabelText("Desde")).toHaveAccessibleDescription("Selecciona una fecha.");
  });

  it("las reglas van antes del historial y siguen montadas mientras se recargan los movimientos", async () => {
    mock.onGet("/wallet-rules/").reply(200, []);
    show("/wallets/viaje");
    const rules = await screen.findByRole("heading", { name: "Reglas" });
    const history = screen.getByRole("heading", { name: "Todo tu historial" });
    expect(rules.compareDocumentPosition(history) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    act(() => useTransactionsStore.setState({ status: "loading" }));
    expect(screen.getByRole("heading", { name: "Reglas" })).toBe(rules);
    expect(screen.queryByRole("heading", { name: "Todo tu historial" })).not.toBeInTheDocument();
  });

  it("si las reglas no cargan ofrece reintentar", async () => {
    mock.resetHandlers();
    mock.onGet("/wallet-rules/").replyOnce(500);
    mock.onGet("/wallet-rules/").reply(200, []);
    const user = show("/wallets/viaje");
    await user.click(await screen.findByRole("button", { name: "Reintentar" }));
    expect(await screen.findByText("Aún no hay reglas")).toBeInTheDocument();
  });

  it("una cartera inexistente lo dice y enlaza a Carteras", () => {
    show("/wallets/no-existe");
    expect(screen.getByText("No encontramos esta cartera")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Carteras" })).toHaveAttribute("href", "/wallets");
  });
});

describe("describeRule", () => {
  const describe_ = (patch: Partial<WalletRule>) => describeRule(rule(patch), categories);

  it("lee cada tipo de regla como una frase", () => {
    expect(describe_({ keyword: "Netflix" })).toBe('Si el concepto dice "Netflix", va aquí');
    expect(describe_({ rule_type: "Category", category_id: "food" })).toBe("Si la categoría es Comida, va aquí");
    expect(describe_({ rule_type: "TransactionType", transaction_type: "income" })).toBe("Si es dinero que entró, va aquí");
    expect(describe_({ rule_type: "TransactionType", transaction_type: "expense" })).toBe("Si es dinero que salió, va aquí");
    expect(describe_({ rule_type: "DateRange", date_from: "2026-01-01", date_to: "2026-01-31" })).toBe("Si la fecha es del 1 ene 2026 al 31 ene 2026, va aquí");
    expect(describe_({ rule_type: "AmountRange", amount_from: 100, amount_to: 500 })).toBe("Si el monto está entre $100.00 y $500.00, va aquí");
  });

  it("con un solo límite", () => {
    expect(describe_({ rule_type: "DateRange", date_from: "2026-01-01" })).toBe("Si la fecha es desde el 1 ene 2026, va aquí");
    expect(describe_({ rule_type: "DateRange", date_to: "2026-01-31" })).toBe("Si la fecha es hasta el 31 ene 2026, va aquí");
    expect(describe_({ rule_type: "AmountRange", amount_from: 0 })).toBe("Si el monto es de al menos $0.00, va aquí");
    expect(describe_({ rule_type: "AmountRange", amount_to: 500 })).toBe("Si el monto es de máximo $500.00, va aquí");
  });

  it("una categoría que ya no existe", () => {
    expect(describe_({ rule_type: "Category", category_id: "x" })).toBe("Si la categoría es una que ya no existe, va aquí");
  });
});
