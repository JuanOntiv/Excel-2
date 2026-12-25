import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import MockAdapter from "axios-mock-adapter";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apiClient } from "../src/api/client";
import { TransactionsView } from "../src/components/transactions/TransactionsView";
import { useCategoriesStore } from "../src/store/categoriesStore";
import { useWalletsStore } from "../src/store/walletsStore";
import { TransactionFormModal } from "../src/components/transactions/TransactionFormModal";
import { NewMovementProvider } from "../src/context/NewMovementContext";
import { useNewMovement } from "../src/context/NewMovementContextValue";
import { useTransactionsStore } from "../src/store/transactionsStore";
import { useGoalsStore } from "../src/store/goalsStore";
import type { Category, Transaction, TransactionType, Wallet } from "../src/types";

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("../src/context/ToastContextValue", () => ({ useToast: () => ({ toast }) }));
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
afterEach(() => { mock.restore(); vi.restoreAllMocks(); vi.clearAllMocks(); useTransactionsStore.getState().reset(); useCategoriesStore.getState().reset(); useWalletsStore.getState().reset(); });

function renderForm(existing: Transaction | null = null, type: TransactionType = "expense") {
  const onClose = vi.fn();
  render(<TransactionFormModal initialType={type} categories={[category]} wallets={[wallet]} defaultWalletId={null} transaction={existing} onClose={onClose}
    onSubmit={async (payload) => {
      if (existing) await useTransactionsStore.getState().update(existing.id, payload);
      else await useTransactionsStore.getState().create(payload);
    }} />);
  return onClose;
}

function fields() {
  return {
    name: screen.getByLabelText("Concepto"),
    description: screen.getByLabelText("Descripción (opcional)"),
    amount: screen.getByLabelText("Monto"),
    date: screen.getByLabelText("Fecha"),
    category: screen.getByLabelText("Categoría"),
    wallet: screen.getByLabelText("Cartera"),
  };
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
    await user.selectOptions(f.wallet, "wallet");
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
    expect(f.wallet).toHaveValue("wallet");
    await user.clear(f.name);
    await user.type(f.name, "Compra editada");
    await user.selectOptions(f.wallet, "");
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
    expect(await screen.findByText("No se pudo guardar el movimiento.")).toBeInTheDocument();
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
  render(<NewMovementProvider><TransactionsView type="expense" /></NewMovementProvider>);
  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: "Nuevo movimiento" }));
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

const salary: Category = { ...category, id: "pay", name: "Nómina", type: "income" };

function Openers() {
  const { openCreate, openEdit } = useNewMovement();
  return (
    <>
      <button onClick={() => openCreate()}>abrir</button>
      <button onClick={() => openCreate({ type: "income" })}>abrir entrada</button>
      <button onClick={() => openCreate({ walletId: "wallet" })}>abrir en cartera</button>
      <button onClick={() => openEdit(transaction)}>abrir edición</button>
    </>
  );
}

function renderProvider(categories = [category, salary]) {
  useCategoriesStore.setState({ items: categories, status: "ready" });
  useWalletsStore.setState({ items: [wallet], status: "ready" });
  useTransactionsStore.setState({ items: [transaction], status: "ready" });
  render(<NewMovementProvider><Openers /></NewMovementProvider>);
  return userEvent.setup();
}

const pressed = (name: string) => screen.getByRole("button", { name }).getAttribute("aria-pressed");

describe("nuevo movimiento desde cualquier pantalla", () => {
  it.each([
    ["abrir", "Salió", "Entró", "Comida"],
    ["abrir entrada", "Entró", "Salió", "Nómina"],
  ])("«%s» marca %s y ofrece solo sus categorías", async (opener, on, off, option) => {
    const user = renderProvider();
    await user.click(screen.getByRole("button", { name: opener }));
    expect(screen.getByRole("dialog", { name: "Nuevo movimiento" })).toBeInTheDocument();
    expect(pressed(on)).toBe("true");
    expect(pressed(off)).toBe("false");
    expect([...(fields().category as HTMLSelectElement).options].map((o) => o.text)).toEqual([option]);
  });

  it("propone la cartera recibida", async () => {
    const user = renderProvider();
    await user.click(screen.getByRole("button", { name: "abrir en cartera" }));
    expect(fields().wallet).toHaveValue("wallet");
  });

  it("al cambiar de Salió a Entró no envía la categoría elegida antes", async () => {
    mock.onPost("/transactions/").reply(201, { ...transaction, id: "new", type: "income", category_id: "pay" });
    const user = renderProvider();
    await user.click(screen.getByRole("button", { name: "abrir" }));
    await user.selectOptions(fields().category, "cat");
    await user.click(screen.getByRole("button", { name: "Entró" }));
    await user.type(fields().amount, "100");
    await user.type(fields().name, "Pago");
    await user.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(JSON.parse(mock.history.post[0].data)).toMatchObject({ type: "income", category_id: "pay", wallet_id: null });
    expect(toast.success).toHaveBeenCalledWith("Movimiento guardado");
  });

  it("al editar no deja cambiar el tipo ni lo envía", async () => {
    mock.onPatch("/transactions/tx").reply(200, transaction);
    const user = renderProvider();
    await user.click(screen.getByRole("button", { name: "abrir edición" }));
    expect(screen.getByRole("dialog", { name: "Editar movimiento" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Salió" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Entró" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(JSON.parse(mock.history.patch[0].data)).not.toHaveProperty("type");
    expect(toast.success).toHaveBeenCalledWith("Movimiento actualizado");
  });

  it("al editar conserva una categoría oculta", async () => {
    mock.onPatch("/transactions/tx").reply(200, transaction);
    const user = renderProvider([{ ...category, is_hidden: true }, salary]);
    await user.click(screen.getByRole("button", { name: "abrir edición" }));
    expect(fields().category).toHaveValue("cat");
    await user.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(mock.history.patch).toHaveLength(1));
    expect(JSON.parse(mock.history.patch[0].data)).toMatchObject({ category_id: "cat" });
  });

  it("al editar pide otra categoría si la anterior ya no existe", async () => {
    mock.onPatch("/transactions/tx").reply(200, transaction);
    const user = renderProvider([salary, { ...category, id: "other", name: "Casa" }]);
    await user.click(screen.getByRole("button", { name: "abrir edición" }));
    expect(fields().category).toHaveValue("");
    expect(screen.getByText("La categoría de este movimiento ya no existe. Elige otra.")).toBeInTheDocument();
    fireEvent.submit(fields().name.closest("form")!);
    expect(mock.history.patch).toHaveLength(0);
    await user.selectOptions(fields().category, "other");
    await user.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(mock.history.patch).toHaveLength(1));
    expect(JSON.parse(mock.history.patch[0].data)).toMatchObject({ category_id: "other" });
  });

  it("al borrar la descripción la envía vacía", async () => {
    mock.onPatch("/transactions/tx").reply(200, transaction);
    const user = renderProvider();
    await user.click(screen.getByRole("button", { name: "abrir edición" }));
    await user.clear(fields().description);
    await user.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(mock.history.patch).toHaveLength(1));
    expect(JSON.parse(mock.history.patch[0].data)).toHaveProperty("description", "");
  });

  it("una descripción que ya estaba vacía no se envía", async () => {
    mock.onPatch("/transactions/tx").reply(200, transaction);
    const onClose = renderForm({ ...transaction, description: null });
    await userEvent.setup().click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    expect(JSON.parse(mock.history.patch[0].data)).not.toHaveProperty("description");
  });

  it("si la cartera del movimiento ya no existe, muestra y envía General", async () => {
    mock.onPatch("/transactions/tx").reply(200, transaction);
    const user = renderProvider();
    useWalletsStore.setState({ items: [{ ...wallet, id: "general", name: "General", is_default: true }] });
    await user.click(screen.getByRole("button", { name: "abrir edición" }));
    expect(fields().wallet).toHaveValue("");
    await user.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(mock.history.patch).toHaveLength(1));
    expect(JSON.parse(mock.history.patch[0].data)).toHaveProperty("wallet_id", null);
  });

  it("mientras cargan las carteras y categorías conserva las del movimiento", async () => {
    mock.onPatch("/transactions/tx").reply(200, transaction);
    const user = renderProvider([]);
    useWalletsStore.setState({ items: [], status: "loading" });
    await user.click(screen.getByRole("button", { name: "abrir edición" }));
    await user.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(mock.history.patch).toHaveLength(1));
    expect(JSON.parse(mock.history.patch[0].data)).toMatchObject({ wallet_id: "wallet", category_id: "cat" });
  });

  it("no ofrece categorías ocultas al crear", async () => {
    const user = renderProvider([category, { ...category, id: "hidden", name: "Oculta", is_hidden: true }]);
    await user.click(screen.getByRole("button", { name: "abrir" }));
    expect(screen.queryByRole("option", { name: "Oculta" })).not.toBeInTheDocument();
  });

  it("doble clic en Guardar hace una sola petición y no deja cerrar mientras guarda", async () => {
    let finish = () => {};
    mock.onPost("/transactions/").reply(() => new Promise((resolve) => { finish = () => resolve([201, { ...transaction, id: "new" }]); }));
    const user = renderProvider();
    await user.click(screen.getByRole("button", { name: "abrir" }));
    await user.type(fields().amount, "100");
    await user.type(fields().name, "Compra");
    await user.dblClick(screen.getByRole("button", { name: "Guardar" }));
    fireEvent.submit(fields().name.closest("form")!);
    await user.keyboard("{Escape}");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    finish();
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(mock.history.post).toHaveLength(1);
  });

  it("pide los campos en el orden acordado", async () => {
    const user = renderProvider();
    await user.click(screen.getByRole("button", { name: "abrir" }));
    const controls = [...screen.getByRole("dialog").querySelectorAll("input, select")];
    const f = fields();
    expect(controls).toEqual([f.amount, f.name, f.category, f.date, f.wallet, f.description]);
  });
});
