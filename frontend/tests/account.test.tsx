import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import MockAdapter from "axios-mock-adapter";
import type { ReactNode } from "react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apiClient } from "../src/api/client";
import { AuthContext } from "../src/context/AuthContextValue";
import { NewMovementProvider } from "../src/context/NewMovementContext";
import Admin from "../src/pages/Admin";
import History from "../src/pages/History";
import Settings from "../src/pages/Settings";
import type { ActivityLog, User } from "../src/types";

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
const confirm = vi.hoisted(() => vi.fn());
const toggleTheme = vi.hoisted(() => vi.fn());
vi.mock("../src/context/ToastContextValue", () => ({ useToast: () => ({ toast }) }));
vi.mock("../src/context/ConfirmContextValue", () => ({ useConfirm: () => confirm }));
vi.mock("../src/context/ThemeContextValue", () => ({ useTheme: () => ({ theme: "light", toggleTheme }) }));
vi.mock("../src/components/notifications/NotificationBell", () => ({ NotificationBell: () => null }));

const me: User = { id: "u", name: "Ana", mail: "ana@example.com", is_active: true, is_admin: true, email_verified: true, created_at: "2026-01-01T12:00:00", updated_at: "" };
const logout = vi.fn(async () => {});

let mock: MockAdapter;
beforeEach(() => {
  mock = new MockAdapter(apiClient, { onNoMatch: "throwException" });
  confirm.mockResolvedValue(true);
});
afterEach(() => {
  vi.useRealTimers();
  mock.restore();
  vi.clearAllMocks();
});

function LocationProbe() {
  const { pathname, search } = useLocation();
  return <output data-testid="location">{pathname + search}</output>;
}

function show(page: ReactNode) {
  render(
    <AuthContext.Provider value={{ user: me, isLoading: false, login: vi.fn(), logout, refreshUser: vi.fn() }}>
      <MemoryRouter initialEntries={["/x"]}>
        <NewMovementProvider>{page}</NewMovementProvider>
        <LocationProbe />
      </MemoryRouter>
    </AuthContext.Provider>,
  );
  return userEvent.setup();
}

describe("configuración", () => {
  it("agrupa las acciones delicadas en «Cuenta y sesiones»", () => {
    show(<Settings />);
    for (const name of ["Perfil", "Contraseña", "Apariencia", "Cuenta y sesiones"]) {
      expect(screen.getByRole("heading", { name })).toBeInTheDocument();
    }
    expect(screen.queryByText("Zona de peligro")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Nuevo movimiento" })).toBeInTheDocument();
  });

  it("desactivar sigue pidiendo la contraseña y confirma con su verbo", async () => {
    mock.onDelete("/users/me").reply(204);
    const user = show(<Settings />);
    await user.click(screen.getByRole("button", { name: "Desactivar cuenta" }));
    expect(mock.history.delete).toHaveLength(0);
    await user.type(screen.getByLabelText("Confirma tu contraseña"), "Prueba#2026x");
    await user.click(screen.getByRole("button", { name: "Desactivar cuenta" }));
    await waitFor(() => expect(logout).toHaveBeenCalled());
    expect(confirm).toHaveBeenCalledWith(expect.objectContaining({ confirmLabel: "Desactivar cuenta" }));
    expect(JSON.parse(mock.history.delete[0].data)).toEqual({ current_password: "Prueba#2026x" });
  });

  it("cerrar todas las sesiones confirma con su verbo", async () => {
    mock.onPost("/users/me/logout-all").reply(200, {});
    const user = show(<Settings />);
    await user.click(screen.getByRole("button", { name: "Cerrar sesión en todos los dispositivos" }));
    await waitFor(() => expect(logout).toHaveBeenCalled());
    expect(confirm).toHaveBeenCalledWith(expect.objectContaining({ confirmLabel: "Cerrar sesión" }));
  });

  it("al cambiar la contraseña sale y lo explica en la entrada", async () => {
    mock.onPost("/users/me/change-password").reply(200, {});
    const user = show(<Settings />);
    await user.type(screen.getByLabelText("Contraseña actual"), "Vieja#2026xx");
    await user.type(screen.getByLabelText("Nueva contraseña"), "Prueba#2026x");
    await user.type(screen.getByLabelText("Confirmar contraseña"), "Prueba#2026x");
    await user.click(screen.getByRole("button", { name: "Actualizar contraseña" }));
    await waitFor(() => expect(screen.getByTestId("location")).toHaveTextContent("/login?session=password_changed"));
    expect(logout).toHaveBeenCalled();
    expect(JSON.parse(mock.history.post[0].data)).toEqual({ current_password: "Vieja#2026xx", new_password: "Prueba#2026x" });
  });

  it("el tema se elige en Apariencia", async () => {
    const user = show(<Settings />);
    const group = within(screen.getByRole("group", { name: "Tema" }));
    await user.click(group.getByRole("button", { name: "Claro" }));
    expect(toggleTheme).not.toHaveBeenCalled();
    await user.click(group.getByRole("button", { name: "Oscuro" }));
    expect(toggleTheme).toHaveBeenCalledTimes(1);
  });
});

const log = (id: string, created_at: string, patch: Partial<ActivityLog> = {}): ActivityLog => ({
  id, user_id: "u", action: "CREATE", level: "INFO", table: "transactions", detail: id, created_at, ...patch,
});

describe("historial", () => {
  it("agrupa la actividad por día y abre el detalle", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 11, 25, 12));
    mock.onGet("/logs/").reply(200, [
      log("Café", "2026-12-25T09:00:00"),
      log("Cine", "2026-12-24T20:00:00"),
      log("Pan", "2026-12-24T08:00:00"),
    ]);
    const user = show(<History />);
    const today = (await screen.findByRole("heading", { name: "Hoy" })).closest("section")!;
    const yesterday = screen.getByRole("heading", { name: "Ayer" }).closest("section")!;
    expect(within(today).getAllByRole("listitem")).toHaveLength(1);
    expect(within(yesterday).getAllByRole("listitem")).toHaveLength(2);

    const row = within(today).getByRole("button", { name: /Creaste "Café"/ });
    expect(row).toHaveAttribute("aria-expanded", "false");
    await user.click(row);
    expect(within(today).getByText("un movimiento")).toBeInTheDocument();
  });

  it("«Limpiar» borra también una fecha mal escrita", async () => {
    mock.onGet("/logs/").reply(200, []);
    const user = show(<History />);
    await screen.findByText("Sin actividad registrada todavía");
    await user.type(screen.getByLabelText("Desde"), "31/02/2026");
    await user.type(screen.getByLabelText("Buscar"), "x");
    await user.click(screen.getByRole("button", { name: "Limpiar" }));
    expect(screen.getByLabelText("Desde")).toHaveValue("");
  });

  it("si la carga falla lo dice y deja reintentar", async () => {
    mock.onGet("/logs/").replyOnce(500).onGet("/logs/").reply(200, []);
    const user = show(<History />);
    await user.click(await screen.findByRole("button", { name: "Reintentar" }));
    expect(await screen.findByText("Sin actividad registrada todavía")).toBeInTheDocument();
  });
});

describe("administración", () => {
  const other: User = { ...me, id: "o", name: "Luis", mail: "luis@example.com", is_admin: false };

  it("desactivar y reactivar confirman con su verbo", async () => {
    mock.onGet("/users/").reply(200, [me, other, { ...other, id: "i", name: "Iris", is_active: false }]);
    confirm.mockResolvedValue(false);
    const user = show(<Admin />);
    await user.click(await screen.findByRole("button", { name: "Desactivar a Luis" }));
    await user.click(screen.getByRole("button", { name: "Reactivar a Iris" }));
    expect(confirm.mock.calls.map(([options]) => options.confirmLabel)).toEqual(["Desactivar", "Reactivar"]);
    expect(screen.getByRole("button", { name: "Desactivar a Ana" })).toBeDisabled();
  });

  it("enviar el enlace de recuperación exige la contraseña de administración", async () => {
    mock.onGet("/users/").reply(200, [other]);
    mock.onPost("/users/o/account-recovery").replyOnce(400).onPost("/users/o/account-recovery").reply(204);
    const user = show(<Admin />);
    await user.click(await screen.findByRole("button", { name: "Recuperar cuenta de Luis" }));
    const dialog = within(screen.getByRole("dialog", { name: "Enviar enlace de recuperación" }));
    await user.type(dialog.getByLabelText("Tu contraseña de administrador"), "Prueba#2026x");
    await user.click(dialog.getByRole("button", { name: "Enviar enlace" }));
    expect(await dialog.findByRole("alert")).toHaveTextContent("Tu contraseña de administrador es incorrecta.");
    await user.click(dialog.getByRole("button", { name: "Enviar enlace" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(toast.success).toHaveBeenCalledWith("El proveedor aceptó el correo de recuperación.");
    expect(JSON.parse(mock.history.post[1].data)).toEqual({ current_password: "Prueba#2026x" });
  });
});
