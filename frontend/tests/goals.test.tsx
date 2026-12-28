import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import MockAdapter from "axios-mock-adapter";
import { readFileSync } from "node:fs";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apiClient } from "../src/api/client";
import { goalView } from "../src/components/goals/goalView";
import { GoalCard } from "../src/components/home/GoalCard";
import { NewMovementProvider } from "../src/context/NewMovementContext";
import Goals from "../src/pages/Goals";
import { useCategoriesStore } from "../src/store/categoriesStore";
import { useGoalsStore } from "../src/store/goalsStore";
import { useWalletsStore } from "../src/store/walletsStore";
import type { GoalProgress } from "../src/types";

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
const confirm = vi.hoisted(() => vi.fn());
vi.mock("../src/context/ThemeContextValue", () => ({ useTheme: () => ({ theme: "light", toggleTheme: vi.fn() }) }));
vi.mock("../src/context/ToastContextValue", () => ({ useToast: () => ({ toast }) }));
vi.mock("../src/context/ConfirmContextValue", () => ({ useConfirm: () => confirm }));
vi.mock("../src/components/notifications/NotificationBell", () => ({ NotificationBell: () => null }));

const goal = (name: string, patch: Partial<GoalProgress> = {}): GoalProgress => ({
  id: name, user_id: "u", name, description: null, goal_type: "savings", target_amount: 5000,
  start_date: "2026-12-01T00:00:00", end_date: "2026-12-31T00:00:00", wallet_id: null, category_id: null,
  status: "active", is_active: true, created_at: "2026-12-01T00:00:00", updated_at: "2026-12-01T00:00:00",
  current_amount: 3500, remaining: 1500, percentage: 70, is_on_track: false, can_close: false, ...patch,
});
const limit = (name: string, remaining: number, patch: Partial<GoalProgress> = {}) =>
  goal(name, {
    goal_type: "expense_limit", target_amount: 1000, current_amount: 1000 - remaining, remaining,
    percentage: (1000 - remaining) / 10, is_on_track: remaining >= 0, can_close: remaining < 0, ...patch,
  });

let mock: MockAdapter;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 24, 21));
  mock = new MockAdapter(apiClient, { onNoMatch: "throwException" });
  useCategoriesStore.setState({ items: [], status: "ready" });
  useWalletsStore.setState({ items: [], status: "ready", error: null });
});

afterEach(() => {
  vi.useRealTimers();
  mock.restore();
  vi.clearAllMocks();
  useGoalsStore.getState().reset();
  useCategoriesStore.getState().reset();
  useWalletsStore.getState().reset();
});

function show(goals: GoalProgress[]) {
  useGoalsStore.setState({ items: goals, status: "ready", error: null });
  const view = render(
    <MemoryRouter>
      <NewMovementProvider>
        <Goals />
      </NewMovementProvider>
    </MemoryRouter>,
  );
  return { user: userEvent.setup(), ...view };
}

const card = (name: string) => screen.getByRole("heading", { name }).closest("article")!;

describe("goalView", () => {
  it("un ahorro sin alcanzar está en progreso, no mal", () => {
    expect(goalView(goal("a"))).toEqual({ state: "progress", caption: "Te faltan $1,500", barTone: "ink" });
  });

  it("un límite dice cuánto queda o por cuánto se pasó", () => {
    expect(goalView(limit("a", 300))).toEqual({ state: "progress", caption: "Te quedan $300", barTone: "wine" });
    expect(goalView(limit("a", -200))).toEqual({ state: "exceeded", caption: "Te pasaste por $200", barTone: "wine" });
  });

  it("al llegar al objetivo está alcanzada", () => {
    const reached = goal("a", { current_amount: 5000, remaining: 0, percentage: 100, can_close: true });
    expect(goalView(reached)).toMatchObject({ state: "reached", caption: "Ya llegaste a tu meta" });
  });

  it("las que ya no están activas se describen por su estado", () => {
    expect(goalView(goal("a", { status: "achieved" }))).toMatchObject({ state: "closed", caption: "Cumplida" });
    expect(goalView(goal("a", { status: "failed" }))).toMatchObject({ state: "closed", caption: "No cumplida" });
    expect(goalView(goal("a", { status: "cancelled" }))).toMatchObject({ state: "closed", caption: "Cancelada" });
  });
});

describe("pantalla de metas", () => {
  it("el monto es un campo numérico: «1,500» nunca se guarda como 1.5", async () => {
    mock.onPatch("/goals/Viaje").reply(200, {});
    mock.onGet("/goals/").reply(200, []);
    const { user } = show([goal("Viaje")]);
    await user.click(screen.getByRole("button", { name: "Editar Viaje" }));
    const amount = screen.getByLabelText("Monto objetivo");
    expect(amount).toHaveAttribute("type", "number");
    await user.clear(amount);
    await user.type(amount, "1,500");
    await user.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(mock.history.patch).toHaveLength(1));
    expect(JSON.parse(mock.history.patch[0].data).target_amount).toBe(1500);
  });

  it("un ahorro al 70 % no se marca en rojo", () => {
    const { container } = show([goal("Viaje")]);
    expect(within(card("Viaje")).getByText("Te faltan $1,500")).toBeInTheDocument();
    expect(within(card("Viaje")).getByText("$3,500")).toBeInTheDocument();
    expect(within(card("Viaje")).getByText(/de \$5,000/)).toBeInTheDocument();
    expect(within(card("Viaje")).getByText(/31 de diciembre/)).toBeInTheDocument();
    expect(container.querySelector(".text-danger")).toBeNull();
  });

  it("la que termina antes va primero y en lima; las demás en blanco", () => {
    show([goal("Lejos", { end_date: "2027-05-01T00:00:00" }), goal("Cerca")]);
    expect(screen.getAllByRole("article").map((a) => within(a).getByRole("heading").textContent)).toEqual(["Cerca", "Lejos"]);
    expect(card("Cerca")).toHaveClass("bg-lime");
    expect(card("Lejos")).toHaveClass("bg-card");
    expect(within(card("Lejos")).getByText(/2027/)).toBeInTheDocument();
  });

  it("sobre la tarjeta lima la barra usa el texto oscuro, también en tema oscuro", () => {
    show([goal("Lejos", { end_date: "2027-05-01T00:00:00" }), goal("Cerca")]);
    const fill = (name: string) => within(card(name)).getByRole("progressbar").firstElementChild;
    expect(fill("Cerca")).toHaveClass("bg-on-accent");
    expect(fill("Lejos")).toHaveClass("bg-ink");
  });

  it("un avance de ahorro negativo deja la barra en 0", () => {
    show([goal("Viaje", { current_amount: -500, remaining: 5500, percentage: -10 })]);
    expect(within(card("Viaje")).getByRole("progressbar")).toHaveAttribute("aria-valuenow", "0");
    expect(within(card("Viaje")).getByText("−$500")).toBeInTheDocument();
    expect(within(card("Viaje")).getByText("0%")).toBeInTheDocument();
  });

  it("dejarla abierta oculta el aviso solo en esta visita y no llama a la API", async () => {
    const goals = [limit("Antojos", -200)];
    const { user, unmount } = show(goals);
    expect(screen.getByRole("button", { name: "Cerrar meta" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Dejarla abierta" }));
    expect(screen.queryByRole("button", { name: "Cerrar meta" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Dejarla abierta" })).not.toBeInTheDocument();
    expect(mock.history.post).toHaveLength(0);
    expect(confirm).not.toHaveBeenCalled();

    unmount();
    show(goals);
    expect(screen.getByRole("button", { name: "Cerrar meta" })).toBeInTheDocument();
  });

  // jsdom no pinta el anillo: se evalúan las reglas de index.css sobre el DOM real.
  it.each(["Cerrar meta", "Dejarla abierta"])("el anillo de «%s» sobre la tarjeta lima es negro en ambos temas", (name) => {
    show([limit("Antojos", -200)]);
    const button = screen.getByRole("button", { name });
    expect(button.closest(".bg-lime")).not.toBeNull();
    const rules = [...readFileSync("src/index.css", "utf8").matchAll(/^ *(\S.*?) :focus-visible \{\s*outline-color: var\((--[\w-]+)\)/gm)];
    // Cada nivel de anidamiento suma especificidad: gana la regla con más niveles.
    const levels = (scope: string) => scope.replace(/:is\([^)]*\)/g, "x").split(" ").length;
    const matching = rules
      .filter(([, scope]) => button.matches(`${scope} *`))
      .sort((a, b) => levels(a[1]) - levels(b[1]));
    expect(matching.at(-1)?.[2]).toBe("--on-accent");
  });

  it("cerrar pide confirmación con su verbo y cierra en el servidor", async () => {
    confirm.mockResolvedValue(true);
    mock.onPost("/goals/Antojos/close").reply(200, {});
    mock.onGet("/goals/").reply(200, [limit("Antojos", -200, { status: "failed", can_close: false })]);
    const { user } = show([limit("Antojos", -200)]);
    await user.click(screen.getByRole("button", { name: "Cerrar meta" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Meta cerrada."));
    expect(confirm).toHaveBeenCalledWith(expect.objectContaining({ confirmLabel: "Cerrar meta" }));
    expect(mock.history.post).toHaveLength(1);
  });

  it("si falla el cierre vuelve a leer las metas y avisa", async () => {
    confirm.mockResolvedValue(true);
    mock.onPost("/goals/Antojos/close").reply(409, {});
    mock.onGet("/goals/").reply(200, [limit("Antojos", 100)]);
    const { user } = show([limit("Antojos", -200)]);
    await user.click(screen.getByRole("button", { name: "Cerrar meta" }));
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("No se pudo cerrar la meta. Comprueba su avance e inténtalo de nuevo."),
    );
    expect(screen.getByText("Te quedan $100")).toBeInTheDocument();
  });

  it("las cerradas y canceladas van en «Metas anteriores», plegada", async () => {
    const { user } = show([
      goal("Activa"),
      goal("Ganada", { status: "achieved" }),
      goal("Perdida", { status: "failed" }),
      goal("Dejada", { status: "cancelled" }),
    ]);
    const toggle = screen.getByRole("button", { name: /Metas anteriores/ });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    for (const name of ["Ganada", "Perdida", "Dejada"]) {
      expect(screen.queryByRole("heading", { name })).not.toBeInTheDocument();
    }
    await user.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    for (const name of ["Ganada", "Perdida", "Dejada"]) {
      expect(card(name)).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: `Cancelar ${name}` })).not.toBeInTheDocument();
    }
  });

  it.each([
    ["Cancelar Viaje", "Cancelar meta", "Meta cancelada."],
    ["Eliminar Viaje", "Eliminar", "Meta eliminada."],
  ])("«%s» confirma con su verbo", async (button, confirmLabel, message) => {
    confirm.mockResolvedValue(true);
    mock.onPost("/goals/Viaje/cancel").reply(200, {});
    mock.onDelete("/goals/Viaje").reply(200, {});
    mock.onGet("/goals/").reply(200, []);
    const { user } = show([goal("Viaje")]);
    await user.click(screen.getByRole("button", { name: button }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith(message));
    expect(confirm).toHaveBeenCalledWith(expect.objectContaining({ confirmLabel }));
  });

  it("sin metas invita a crear una", async () => {
    const { user } = show([]);
    await user.click(screen.getByRole("button", { name: "Crear una meta" }));
    expect(screen.getByRole("dialog", { name: "Nueva meta" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Nuevo movimiento" })).toBeInTheDocument();
  });

  it("mientras carga muestra una silueta y si falla deja reintentar", async () => {
    const { user } = show([]);
    act(() => useGoalsStore.setState({ status: "loading" }));
    expect(screen.getByRole("status", { name: "Cargando metas" })).toBeInTheDocument();
    mock.onGet("/goals/").reply(200, [goal("Viaje")]);
    act(() => useGoalsStore.setState({ status: "error", error: "No se pudieron cargar las metas." }));
    await user.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByRole("heading", { name: "Viaje" })).toBeInTheDocument();
  });

  it("guarda una meta nueva", async () => {
    mock.onPost("/goals/").reply(201, {});
    mock.onGet("/goals/").reply(200, []);
    const { user } = show([]);
    await user.click(screen.getByRole("button", { name: "Nueva meta" }));
    await user.type(screen.getByLabelText("Nombre"), "Viaje");
    await user.type(screen.getByLabelText("Monto objetivo"), "1500.50");
    await user.type(screen.getByLabelText("Desde"), "01/12/2026");
    await user.type(screen.getByLabelText("Hasta"), "31/12/2026");
    await user.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Meta creada."));
    expect(JSON.parse(mock.history.post[0].data)).toEqual({
      name: "Viaje", goal_type: "income", target_amount: 1500.5, start_date: "2026-12-01", end_date: "2026-12-31",
      wallet_id: null, category_id: null,
    });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("sin fechas no guarda y las pide en cada campo", async () => {
    const { user } = show([]);
    await user.click(screen.getByRole("button", { name: "Nueva meta" }));
    await user.type(screen.getByLabelText("Nombre"), "Viaje");
    await user.type(screen.getByLabelText("Monto objetivo"), "10");
    await user.click(screen.getByRole("button", { name: "Guardar" }));
    expect(screen.getAllByText("Selecciona una fecha.")).toHaveLength(2);
    expect(screen.getByLabelText("Desde")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("Hasta")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("Desde")).toHaveFocus();
    expect(mock.history.post).toHaveLength(0);
  });

  it("al editar se puede borrar la descripción", async () => {
    mock.onPatch("/goals/Viaje").reply(200, {});
    mock.onGet("/goals/").reply(200, []);
    const { user } = show([goal("Viaje", { description: "Playa" })]);
    await user.click(screen.getByRole("button", { name: "Editar Viaje" }));
    await user.clear(screen.getByLabelText("Descripción (opcional)"));
    await user.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(mock.history.patch).toHaveLength(1));
    expect(JSON.parse(mock.history.patch[0].data)).toHaveProperty("description", "");
  });
});

describe("tarjeta de meta del inicio", () => {
  const home = (g: GoalProgress) =>
    render(
      <MemoryRouter>
        <GoalCard goal={g} />
      </MemoryRouter>,
    );

  it("usa el mismo texto que la pantalla de metas", () => {
    home(goal("Viaje", { current_amount: 5000, remaining: 0, percentage: 100, can_close: true }));
    expect(screen.getByText("Ya llegaste a tu meta")).toBeInTheDocument();
  });

  it("un límite usa la barra en vino", () => {
    const { container } = home(limit("Antojos", 300));
    expect(screen.getByText("Te quedan $300")).toBeInTheDocument();
    expect(container.querySelector(".bg-wine")).toHaveStyle({ width: "70%" });
  });
});
