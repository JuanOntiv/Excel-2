import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import MockAdapter from "axios-mock-adapter";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apiClient } from "../src/api/client";
import { TransactionsView } from "../src/components/transactions/TransactionsView";
import { useCategoriesStore } from "../src/store/categoriesStore";
import { useWalletsStore } from "../src/store/walletsStore";
import { TransactionFormModal } from "../src/components/transactions/TransactionFormModal";
import { useTransactionsStore } from "../src/store/transactionsStore";
import { useGoalsStore } from "../src/store/goalsStore";
import type { Category, Transaction, TransactionType, Wallet } from "../src/types";

vi.mock("../src/context/ToastContextValue", () => ({ useToast: () => ({ toast: { success: vi.fn(), error: vi.fn() } }) }));
vi.mock("../src/context/ConfirmContextValue", () => ({ useConfirm: () => vi.fn() }));
vi.mock("../src/components/notifications/NotificationBell", () => ({ NotificationBell: () => null }));
vi.mock("../src/components/charts/TimeBarChart", () => ({ TimeBarChart: () => null }));
vi.mock("../src/components/charts/CategoryDonut", () => ({ CategoryDonut: () => null }));

const category: Category = { id: "cat", user_id: null, name: "Comida", type: "expense", is_active: true, is_hidden: false, color: null, created_at: "2026-01-01", updated_at: "2026-01-01" };
const wallet: Wallet = { id: "wallet", user_id: "user", name: "Viaje", description: null, is_default: false, is_active: true, created_at: "2026-01-01", updated_at: "2026-01-01" };
const transaction: Transaction = { id: "tx", user_id: "user", name: "Compra", description: "Almuerzo", amount: 100, type: "expense", date: "2026-01-02", category_id: "cat", wallet_id: "wallet", wallet_ids: ["wallet"], is_active: true, created_at: "2026-01-02", updated_at: "2026-01-02" };
let mock: MockAdapter;
beforeEach(() => {
  mock = new MockAdapter(apiClient, { onNoMatch: "throwException" });
  useTransactionsStore.getState().reset();
  vi.spyOn(useGoalsStore.getState(), "revalidate").mockResolvedValue();
});
afterEach(() => { mock.restore(); vi.restoreAllMocks(); useTransactionsStore.getState().reset(); });

function renderForm(existing: Transaction | null = null, type: TransactionType = "expense") {
  const onClose = vi.fn();
  render(<TransactionFormModal type={type} categories={[category]} wallets={[wallet]} defaultWalletId={null} transaction={existing} onClose={onClose}
    onSubmit={async (payload) => {
      if (existing) await useTransactionsStore.getState().update(existing.id, payload);
      else await useTransactionsStore.getState().create({ ...payload, type });
    }} />);
  return onClose;
}

function fields() {
  const modal = document.querySelector("div.fixed") as HTMLElement;
  const inputs = within(modal).getAllByRole("textbox");
  return { name: inputs[0], description: inputs[1], amount: inputs[2], date: modal.querySelector('input[type="date"]') as HTMLInputElement, selects: within(modal).getAllByRole("combobox") };
}

describe("formulario de transacciones", () => {
  it("crea un egreso con categoría y cartera, y actualiza el store", async () => {
    mock.onPost("/transactions/").reply(201, transaction);
    const onClose = renderForm();
    const user = userEvent.setup();
    const f = fields();
    await user.type(f.name, "Compra");
    await user.type(f.description, "Almuerzo");
    await user.type(f.amount, "100");
    fireEvent.change(f.date, { target: { value: "2026-01-02" } });
    await user.selectOptions(f.selects[1], "wallet");
    await user.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    expect(JSON.parse(mock.history.post[0].data)).toEqual({ name: "Compra", description: "Almuerzo", amount: 100, date: "2026-01-02", category_id: "cat", wallet_id: "wallet", type: "expense" });
    expect(useTransactionsStore.getState().items).toEqual([transaction]);
    expect(useGoalsStore.getState().revalidate).toHaveBeenCalled();
  });

  it("edita un movimiento y elimina la asignación manual con null explícito", async () => {
    useTransactionsStore.setState({ items: [transaction] });
    mock.onPatch("/transactions/tx").reply(200, { ...transaction, name: "Compra editada", wallet_id: null, wallet_ids: [] });
    const onClose = renderForm(transaction);
    const user = userEvent.setup();
    const f = fields();
    expect(f.name).toHaveValue("Compra");
    expect(f.selects[1]).toHaveValue("wallet");
    await user.clear(f.name);
    await user.type(f.name, "Compra editada");
    await user.selectOptions(f.selects[1], "");
    await user.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    expect(JSON.parse(mock.history.patch[0].data)).toMatchObject({ name: "Compra editada", wallet_id: null });
    expect(useTransactionsStore.getState().items[0]).toMatchObject({ name: "Compra editada", wallet_id: null });
  });

  it("rechaza un monto cero sin enviar la solicitud", async () => {
    const onClose = renderForm();
    const user = userEvent.setup();
    await user.type(fields().name, "Compra");
    await user.type(fields().amount, "0");
    await user.click(screen.getByRole("button", { name: "Guardar" }));
    expect(screen.getByText("El monto debe ser un número mayor a 0.")).toBeInTheDocument();
    expect(mock.history.post).toHaveLength(0);
    expect(onClose).not.toHaveBeenCalled();
  });

  it("mantiene abierto el formulario y los datos cuando falla el guardado", async () => {
    mock.onPatch("/transactions/tx").reply(500);
    useTransactionsStore.setState({ items: [transaction] });
    const onClose = renderForm(transaction);
    await userEvent.setup().click(screen.getByRole("button", { name: "Guardar" }));
    expect(await screen.findByText("No se pudo guardar la transacción.")).toBeInTheDocument();
    expect(fields().name).toHaveValue("Compra");
    expect(onClose).not.toHaveBeenCalled();
    expect(useTransactionsStore.getState().items).toEqual([transaction]);
  });
});

 it("abre creación y edición desde la vista compartida y actualiza el historial", async () => {
  useCategoriesStore.setState({ items: [category], status: "ready" });
  useWalletsStore.setState({ items: [wallet], status: "ready" });
  useTransactionsStore.setState({ items: [], status: "ready" });
  mock.onPost("/transactions/").reply(201, transaction);
  mock.onPatch("/transactions/tx").reply(200, { ...transaction, name: "Compra corregida" });
  render(<TransactionsView type="expense" />);
  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: "Nuevo egreso" }));
  await user.type(fields().name, "Compra");
  await user.type(fields().amount, "100");
  await user.click(screen.getByRole("button", { name: "Guardar" }));
  expect((await screen.findAllByText("Compra")).length).toBeGreaterThan(0);
  const row = screen.getAllByText("Compra")[0].closest("tr")!;
  const edit = row.querySelector("svg.lucide-pencil")!.closest("button")!;
  await user.click(edit);
  await user.clear(fields().name);
  await user.type(fields().name, "Compra corregida");
  await user.click(screen.getByRole("button", { name: "Guardar" }));
  expect((await screen.findAllByText("Compra corregida")).length).toBeGreaterThan(0);
  expect(mock.history.post).toHaveLength(1);
  expect(mock.history.patch).toHaveLength(1);
 });
