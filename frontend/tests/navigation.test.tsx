import { render, screen, within, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "../src/App";
import { BottomNav } from "../src/components/layout/BottomNav";
import { MobileHeader } from "../src/components/layout/MobileHeader";
import { MovementsTabs } from "../src/components/layout/MovementsTabs";
import { Sidebar } from "../src/components/layout/Sidebar";
import { NotificationBell } from "../src/components/notifications/NotificationBell";
import { NewMovementProvider } from "../src/context/NewMovementContext";
import { ConfirmProvider } from "../src/context/ConfirmContext";
import { ToastProvider } from "../src/context/ToastContext";
import { AuthContext } from "../src/context/AuthContextValue";
import { NotificationContext } from "../src/context/NotificationContextValue";
import { ThemeContext } from "../src/context/ThemeContextValue";
import Movements from "../src/pages/Movements";
import { useRecurringStore } from "../src/store/recurringStore";
import { useTransactionsStore } from "../src/store/transactionsStore";
import type { AppNotification, Transaction, User } from "../src/types";

// Solo para las rutas de App: sin sesión real y con un shell que solo pone los proveedores que la página necesita.
vi.mock("../src/routes/ProtectedRoute", () => ({ ProtectedRoute: ({ children }: { children: ReactNode }) => children }));
vi.mock("../src/components/layout/AppShell", async () => {
  const { NewMovementProvider } = await import("../src/context/NewMovementContext");
  const { NotificationContext } = await import("../src/context/NotificationContextValue");
  const none = { notifications: [], unreadCount: 0, isLoading: false, refresh: async () => {}, markRead: async () => {}, markAllRead: async () => {}, remove: async () => {} };
  return {
    AppShell: ({ children }: { children: ReactNode }) => (
      <NotificationContext.Provider value={none}>
        <NewMovementProvider>{children}</NewMovementProvider>
      </NotificationContext.Provider>
    ),
  };
});

const user: User = { id: "u", name: "Ana", mail: "ana@example.com", is_active: true, is_admin: false, email_verified: true, created_at: "2026-01-01", updated_at: "2026-01-01" };
const logout = vi.fn(async () => {});
const toggleTheme = vi.fn();

const marked = () =>
  within(screen.getByRole("group", { name: "Tipo de movimiento" })).getByRole("button", { pressed: true }).textContent;

function LocationProbe() {
  const { pathname, search } = useLocation();
  return <output data-testid="location">{pathname + search}</output>;
}

function renderIn(ui: ReactNode, { path = "/dashboard", admin = false, notifications = [] as AppNotification[] } = {}) {
  return render(
    <ThemeContext.Provider value={{ theme: "light", toggleTheme }}>
      <AuthContext.Provider value={{ user: { ...user, is_admin: admin }, isLoading: false, login: vi.fn(), logout, refreshUser: vi.fn() }}>
        <NotificationContext.Provider value={{ notifications, unreadCount: notifications.filter((n) => !n.is_read).length, isLoading: false, refresh: vi.fn(), markRead: vi.fn(), markAllRead: vi.fn(), remove: vi.fn() }}>
          <MemoryRouter initialEntries={[path]}>
            <ToastProvider><ConfirmProvider><NewMovementProvider>{ui}</NewMovementProvider></ConfirmProvider></ToastProvider>
            <LocationProbe />
          </MemoryRouter>
        </NotificationContext.Provider>
      </AuthContext.Provider>
    </ThemeContext.Provider>
  );
}

const location = () => screen.getByTestId("location").textContent;

afterEach(() => {
  useTransactionsStore.getState().reset();
  useRecurringStore.getState().reset();
  vi.useRealTimers();
  // No usar unstubAllGlobals: quitaría también el storage de setup.ts.
  vi.stubGlobal("matchMedia", undefined);
  vi.clearAllMocks();
});

describe("rutas de movimientos", () => {
  it.each([
    ["/income", "income", "Entró"],
    ["/expenses", "expense", "Salió"],
  ])("%s redirige a /movements reemplazando el historial", async (from, type, tab) => {
    window.history.pushState({}, "", from);
    const entries = window.history.length;
    render(<App />);
    expect(await screen.findByRole("group", { name: "Tipo de movimiento" })).toBeInTheDocument();
    expect(marked()).toBe(tab);
    expect(window.location.pathname + window.location.search).toBe(`/movements?type=${type}`);
    expect(window.history.length).toBe(entries);
  });

  it.each([
    ["/movements", "Todo"],
    ["/movements?type=income", "Entró"],
    ["/movements?type=expense", "Salió"],
    ["/movements?type=otro", "Todo"],
  ])("%s marca %s", (path, tab) => {
    renderIn(<Movements />, { path });
    expect(marked()).toBe(tab);
  });

  it("las pestañas de móvil llevan a Recurrentes y Categorías", async () => {
    renderIn(<MovementsTabs />, { path: "/movements" });
    const tabs = screen.getByRole("group", { name: "Secciones de movimientos" });
    expect(within(tabs).getByRole("button", { name: "Movimientos" })).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(within(tabs).getByRole("button", { name: "Recurrentes" }));
    expect(location()).toBe("/recurring");
    await userEvent.click(within(tabs).getByRole("button", { name: "Categorías" }));
    expect(location()).toBe("/categories");
  });
});

describe("barra inferior", () => {
  it("tiene cuatro secciones y el botón Nuevo movimiento", async () => {
    renderIn(<BottomNav />, { admin: true });
    const nav = screen.getByRole("navigation");
    expect(within(nav).getAllByRole("link").map((a) => a.textContent)).toEqual(["Inicio", "Movimientos", "Carteras", "Metas"]);
    expect(within(nav).getAllByRole("button")).toHaveLength(1);
    await userEvent.click(within(nav).getByRole("button", { name: "Nuevo movimiento" }));
    expect(screen.getByRole("dialog", { name: "Nuevo movimiento" })).toBeInTheDocument();
    expect(location()).toBe("/dashboard");
  });

  it.each(["/movements", "/recurring", "/categories"])("marca Movimientos en %s", (path) => {
    renderIn(<BottomNav />, { path });
    expect(screen.getByRole("link", { name: "Movimientos" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Inicio" })).not.toHaveAttribute("aria-current");
  });
});

describe("cuenta", () => {
  it("el encabezado de móvil cambia el tema sin abrir la cuenta", async () => {
    renderIn(<MobileHeader />);
    await userEvent.click(screen.getByRole("button", { name: "Cambiar a modo oscuro" }));
    expect(toggleTheme).toHaveBeenCalledOnce();
  });

  it("abre una hoja con las opciones y sin Administración", async () => {
    renderIn(<MobileHeader />);
    await userEvent.click(screen.getByRole("button", { name: "Cuenta" }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByRole("link", { name: "Historial" })).toHaveAttribute("href", "/history");
    expect(within(dialog).getByRole("link", { name: "Configuración" })).toHaveAttribute("href", "/settings");
    expect(within(dialog).queryByRole("link", { name: "Administración" })).not.toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("button", { name: "Modo oscuro" }));
    expect(toggleTheme).toHaveBeenCalledOnce();
    await userEvent.click(within(dialog).getByRole("button", { name: "Cerrar sesión" }));
    expect(logout).toHaveBeenCalledOnce();
    await waitFor(() => expect(location()).toBe("/login"));
  });

  it("muestra Administración a administradores y se cierra al navegar", async () => {
    renderIn(<MobileHeader />, { admin: true });
    await userEvent.click(screen.getByRole("button", { name: "Cuenta" }));
    await userEvent.click(screen.getByRole("link", { name: "Administración" }));
    expect(location()).toBe("/admin");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("en el menú lateral ofrece las opciones y Escape las cierra", async () => {
    renderIn(<Sidebar />, { admin: true });
    expect(screen.getByRole("link", { name: "Administración" })).toHaveAttribute("title", "Administración");
    await userEvent.click(screen.getByRole("button", { name: "Cuenta de Ana" }));
    expect(screen.getByRole("link", { name: "Historial" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cerrar sesión" })).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "Administración" })).toHaveLength(1);
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("link", { name: "Historial" })).not.toBeInTheDocument();
  });
});

describe("avisos", () => {
  const notification: AppNotification = { id: "n", type: "TRANSACTION_CREATED", title: "Movimiento creado", message: "Compra", is_read: false, entity_type: "transaction_expense", entity_id: "tx", created_at: "2026-12-01T00:00:00", read_at: null };

  it.each([
    ["escritorio", false],
    ["móvil", true],
  ])("en %s abre Avisos y lleva al movimiento", async (_name, mobile) => {
    vi.stubGlobal("matchMedia", () => ({ matches: mobile, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    renderIn(<NotificationBell />, { notifications: [notification] });
    await userEvent.click(screen.getByRole("button", { name: "Avisos, 1 sin leer" }));
    expect(screen.getByRole("heading", { name: "Avisos" })).toBeInTheDocument();
    expect(screen.queryByRole("dialog") !== null).toBe(mobile);
    await userEvent.click(screen.getByRole("button", { name: /^Movimiento creado/ }));
    expect(location()).toBe("/movements?type=expense");
  });
});

describe("tarjeta de ánimo", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 11, 20, 12));
    useRecurringStore.setState({ items: [], status: "ready" });
  });

  const movement = (id: string, type: "income" | "expense", amount: number): Transaction => ({ id, user_id: "u", name: id, description: null, amount, type, date: "2026-12-05T00:00:00", category_id: "c", wallet_id: null, wallet_ids: [], is_active: true, created_at: "2026-12-05", updated_at: "2026-12-05" });
  const load = (income: number, expenses: number, status: "ready" | "partial" = "ready") =>
    useTransactionsStore.setState({ items: [movement("a", "income", income), movement("b", "expense", expenses)], status });

  it("dice Vas bien cuando entró más de lo que salió", () => {
    load(21000, 13260);
    renderIn(<Sidebar />);
    expect(screen.getByText("Vas bien")).toBeInTheDocument();
    expect(screen.getByText("Guardaste $7,740 en diciembre.")).toBeInTheDocument();
  });

  it("avisa cuando salió más de lo que entró", () => {
    load(1000, 1500.5);
    renderIn(<Sidebar />);
    expect(screen.getByText("Ojo con el ritmo")).toBeInTheDocument();
    expect(screen.getByText("Salieron $500.50 más de los que entraron.")).toBeInTheDocument();
  });

  it("no aparece sin datos listos", () => {
    load(21000, 13260, "partial");
    renderIn(<Sidebar />);
    expect(screen.queryByText("Vas bien")).not.toBeInTheDocument();
  });

  it("no aparece sin movimientos en el mes", () => {
    useTransactionsStore.setState({ items: [], status: "ready" });
    renderIn(<Sidebar />);
    expect(screen.queryByText(/Vas bien|Ojo con el ritmo/)).not.toBeInTheDocument();
  });
});
