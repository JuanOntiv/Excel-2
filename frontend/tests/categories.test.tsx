import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import MockAdapter from "axios-mock-adapter";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apiClient } from "../src/api/client";
import { NewMovementProvider } from "../src/context/NewMovementContext";
import Categories from "../src/pages/Categories";
import { useCategoriesStore } from "../src/store/categoriesStore";
import type { Category } from "../src/types";
import { categoryColor, fallbackCategoryColor } from "../src/utils/categoryColor";
import { CATEGORY_PALETTE } from "../src/utils/categoryPalette";

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
const confirm = vi.hoisted(() => vi.fn());
vi.mock("../src/context/ToastContextValue", () => ({ useToast: () => ({ toast }) }));
vi.mock("../src/context/ConfirmContextValue", () => ({ useConfirm: () => confirm }));
vi.mock("../src/components/notifications/NotificationBell", () => ({ NotificationBell: () => null }));

const category = (name: string, patch: Partial<Category> = {}): Category => ({
  id: name, user_id: null, name, type: "expense", is_active: true, is_hidden: false, color: null,
  created_at: "", updated_at: "", ...patch,
});

let mock: MockAdapter;

beforeEach(() => {
  mock = new MockAdapter(apiClient, { onNoMatch: "throwException" });
});

afterEach(() => {
  vi.useRealTimers();
  mock.restore();
  vi.clearAllMocks();
  useCategoriesStore.getState().reset();
});

function show(items: Category[]) {
  useCategoriesStore.setState({ items, status: "ready", error: null });
  render(
    <MemoryRouter initialEntries={["/categories"]}>
      <NewMovementProvider>
        <Categories />
      </NewMovementProvider>
    </MemoryRouter>,
  );
  return userEvent.setup();
}

const section = (name: string) => screen.getByRole("heading", { name }).closest("section")!;

describe("paleta", () => {
  it("no incluye rosa, ni como respaldo", () => {
    expect(CATEGORY_PALETTE).toEqual(["#2563eb", "#0f766e", "#dc2626", "#7c3aed", "#f59e0b", "#059669", "#9a3412", "#78716c"]);
    for (let i = 0; i < 50; i++) expect(CATEGORY_PALETTE).toContain(fallbackCategoryColor(`c${i}`));
  });

  it("un color ya guardado no cambia", () => {
    expect(categoryColor(category("Salud", { color: "#ec4899" }))).toBe("#ec4899");
  });

  it("las de Finsy tienen color propio y distinto; una tuya con el mismo nombre, no", () => {
    const names = ["Salario", "Freelance", "Inversiones", "Otro ingreso", "Comida", "Transporte", "Vivienda", "Servicios",
      "Salud", "Entretenimiento", "Viajes", "Educación", "Vestimenta", "Otro gasto"];
    expect(new Set(names.map((n) => categoryColor(category(n)))).size).toBe(names.length);
    expect(categoryColor(category("Salud", { id: "s", user_id: "u" }))).toBe(fallbackCategoryColor("s"));
  });
});

describe("pantalla de categorías", () => {
  it("solo las tuyas se editan y eliminan; todas se ocultan", () => {
    show([category("Vivienda"), category("Mascota", { user_id: "u" })]);
    const own = within(section("Tuyas"));
    const global = within(section("De Finsy"));
    expect(own.getByRole("button", { name: "Editar Mascota" })).toBeInTheDocument();
    expect(own.getByRole("button", { name: "Eliminar Mascota" })).toBeInTheDocument();
    expect(own.getByRole("button", { name: "Ocultar Mascota" })).toBeInTheDocument();
    expect(global.getByRole("button", { name: "Ocultar Vivienda" })).toBeInTheDocument();
    expect(global.queryByRole("button", { name: /Editar|Eliminar/ })).not.toBeInTheDocument();
  });

  it("«Mostrar ocultas» enseña las ocultas y deja volver a mostrarlas", async () => {
    mock.onPatch("/categories/Viajes/preferences").reply(200, {});
    const user = show([category("Viajes", { is_hidden: true })]);
    expect(screen.queryByText("Viajes")).not.toBeInTheDocument();
    await user.click(screen.getByRole("checkbox", { name: "Mostrar ocultas" }));
    await user.click(screen.getByRole("button", { name: "Mostrar Viajes" }));
    await waitFor(() => expect(mock.history.patch).toHaveLength(1));
    expect(JSON.parse(mock.history.patch[0].data)).toEqual({ is_hidden: false });
  });

  it("una propia llamada «Comida» muestra su inicial; la de Finsy, su icono", () => {
    show([category("Comida"), category("mia", { name: "Comida", user_id: "u" })]);
    const own = within(section("Tuyas"));
    expect(own.getByText("C")).toBeInTheDocument();
    expect(within(section("De Finsy")).queryByText("C")).not.toBeInTheDocument();
    expect(section("De Finsy").querySelector("li svg.lucide-utensils")).not.toBeNull();
  });

  it("el color se guarda 400 ms después del último cambio", async () => {
    mock.onPatch("/categories/Salud/preferences").reply(200, {});
    const user = show([category("Salud")]);
    await user.click(screen.getByRole("button", { name: "Cambiar color de Salud" }));
    vi.useFakeTimers();
    fireEvent.click(screen.getByRole("button", { name: "Color #2563eb" }));
    fireEvent.click(screen.getByRole("button", { name: "Color #0f766e" }));
    await act(() => vi.advanceTimersByTimeAsync(399));
    expect(mock.history.patch).toHaveLength(0);
    await act(() => vi.advanceTimersByTimeAsync(1));
    expect(mock.history.patch).toHaveLength(1);
    expect(JSON.parse(mock.history.patch[0].data)).toEqual({ color: "#0f766e" });
  });

  it("Escape cierra el selector y devuelve el foco", async () => {
    const user = show([category("Salud")]);
    const trigger = screen.getByRole("button", { name: "Cambiar color de Salud" });
    await user.click(trigger);
    expect(screen.getByLabelText("Color en hexadecimal")).toHaveFocus();
    await user.keyboard("{Escape}");
    expect(screen.queryByLabelText("Color en hexadecimal")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it("crea una categoría con su color", async () => {
    mock.onPost("/categories/").reply(201, category("Mascota", { user_id: "u" }));
    mock.onPatch("/categories/Mascota/preferences").reply(200, {});
    const user = show([]);
    await user.click(screen.getByRole("button", { name: "Nueva categoría" }));
    await user.type(screen.getByLabelText("Nombre"), "Mascota");
    await user.click(screen.getByRole("button", { name: "Color #9a3412" }));
    await user.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Categoría creada."));
    expect(JSON.parse(mock.history.post[0].data)).toEqual({ name: "Mascota", type: "expense" });
    expect(JSON.parse(mock.history.patch[0].data)).toEqual({ color: "#9a3412" });
  });

  it("eliminar confirma con su verbo", async () => {
    confirm.mockResolvedValue(true);
    mock.onDelete("/categories/Mascota").reply(204);
    const user = show([category("Mascota", { user_id: "u" })]);
    await user.click(screen.getByRole("button", { name: "Eliminar Mascota" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Categoría eliminada."));
    expect(confirm).toHaveBeenCalledWith(expect.objectContaining({ confirmLabel: "Eliminar" }));
  });

  it("elige un icono al crear, con vista previa y búsqueda sin acentos", async () => {
    mock.onPost("/categories/").reply(201, category("Toby", { user_id: "u" }));
    mock.onPatch("/categories/Toby/preferences").reply(200, {});
    const user = show([]);
    await user.click(screen.getByRole("button", { name: "Nueva categoría" }));
    expect(screen.getByTestId("vista-previa")).toHaveTextContent("?");
    await user.type(screen.getByLabelText("Nombre"), "Toby");
    await user.type(screen.getByRole("searchbox", { name: "Buscar icono" }), "telefono{Enter}");
    expect(mock.history.post).toHaveLength(0);
    await user.clear(screen.getByRole("searchbox", { name: "Buscar icono" }));
    await user.type(screen.getByRole("searchbox", { name: "Buscar icono" }), "perro");
    await user.click(screen.getByRole("button", { name: "Perro" }));
    expect(screen.getByTestId("vista-previa").querySelector("svg.lucide-dog")).not.toBeNull();
    await user.click(screen.getByRole("button", { name: "Color #9a3412" }));
    await user.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(mock.history.patch).toHaveLength(1));
    expect(JSON.parse(mock.history.patch[0].data)).toEqual({ color: "#9a3412", icon: "dog" });
  });

  it("en una de Finsy el icono se cambia y se puede volver al de siempre", async () => {
    mock.onPatch("/categories/Comida/preferences").reply(200, {});
    const user = show([category("Comida")]);
    const mark = () => screen.getByRole("button", { name: "Cambiar icono de Comida" });
    await user.click(mark());
    // Enfocar el buscador abriría el teclado en el teléfono.
    expect(screen.getByRole("searchbox", { name: "Buscar icono" })).not.toHaveFocus();
    await user.click(screen.getByRole("button", { name: "Pizza" }));
    await user.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(mark().querySelector("svg.lucide-pizza")).not.toBeNull());
    await user.click(mark());
    await user.click(screen.getByRole("button", { name: "El de siempre" }));
    await user.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(mark().querySelector("svg.lucide-utensils")).not.toBeNull());
    expect(mock.history.patch.map((r) => JSON.parse(r.data))).toEqual([{ icon: "pizza" }, { icon: null }]);
  });

  it("una clave de icono desconocida muestra la inicial", () => {
    show([category("Rara", { user_id: "u", icon: "no-existe" })]);
    expect(within(section("Tuyas")).getByText("R")).toBeInTheDocument();
  });
});
