import { render, screen, within } from "@testing-library/react";
import MockAdapter from "axios-mock-adapter";
import type { ComponentType } from "react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apiClient } from "../src/api/client";
import { AuthContext } from "../src/context/AuthContextValue";
import { NewMovementProvider } from "../src/context/NewMovementContext";
import Admin from "../src/pages/Admin";
import Categories from "../src/pages/Categories";
import Goals from "../src/pages/Goals";
import History from "../src/pages/History";
import Movements from "../src/pages/Movements";
import Recurring from "../src/pages/Recurring";
import Settings from "../src/pages/Settings";
import WalletDetail from "../src/pages/WalletDetail";
import Wallets from "../src/pages/Wallets";
import { useCategoriesStore } from "../src/store/categoriesStore";
import { useGoalsStore } from "../src/store/goalsStore";
import { useRecurringStore } from "../src/store/recurringStore";
import { useTransactionsStore } from "../src/store/transactionsStore";
import { useWalletsStore } from "../src/store/walletsStore";
import type { User } from "../src/types";

vi.mock("../src/context/ToastContextValue", () => ({ useToast: () => ({ toast: { success: vi.fn(), error: vi.fn() } }) }));
vi.mock("../src/context/ConfirmContextValue", () => ({ useConfirm: () => vi.fn() }));
vi.mock("../src/context/ThemeContextValue", () => ({ useTheme: () => ({ theme: "light", toggleTheme: vi.fn() }) }));
vi.mock("../src/components/notifications/NotificationBell", () => ({ NotificationBell: () => null }));
vi.mock("../src/components/charts/TimeBarChart", () => ({ TimeBarChart: () => null }));

const me: User = { id: "u", name: "Ana", mail: "ana@example.com", is_active: true, is_admin: true, email_verified: true, created_at: "2026-01-01T12:00:00", updated_at: "" };
const wallet = { id: "viaje", user_id: "u", name: "Viaje", description: null, is_default: false, is_active: true, created_at: "", updated_at: "" };

let mock: MockAdapter;
beforeEach(() => {
  mock = new MockAdapter(apiClient);
  mock.onAny().reply(200, []);
  useWalletsStore.setState({ items: [wallet], status: "ready", error: null });
  useCategoriesStore.setState({ items: [], status: "ready" });
  useTransactionsStore.setState({ items: [], status: "ready", error: null });
  useGoalsStore.setState({ items: [], status: "ready", error: null });
  useRecurringStore.setState({ items: [], status: "ready", error: null });
});
afterEach(() => {
  mock.restore();
  useWalletsStore.getState().reset();
  useCategoriesStore.getState().reset();
  useTransactionsStore.getState().reset();
  useGoalsStore.getState().reset();
  useRecurringStore.getState().reset();
});

function show(Page: ComponentType, path = "/x", pattern = "/x") {
  render(
    <AuthContext.Provider value={{ user: me, isLoading: false, login: vi.fn(), logout: vi.fn(), refreshUser: vi.fn() }}>
      <MemoryRouter initialEntries={[path]}>
        <NewMovementProvider>
          <Routes>
            <Route path={pattern} element={<Page />} />
          </Routes>
        </NewMovementProvider>
      </MemoryRouter>
    </AuthContext.Provider>,
  );
}

describe("encabezados de pantalla", () => {
  // En móvil ya está el «+» de la barra inferior.
  it.each<[string, ComponentType, string?, string?]>([
    ["Movimientos", Movements],
    ["Recurrentes", Recurring],
    ["Categorías", Categories],
    ["Carteras", Wallets],
    ["Detalle de cartera", WalletDetail, "/wallets/viaje", "/wallets/:walletId"],
    ["Metas", Goals],
    ["Historial", History],
    ["Configuración", Settings],
    ["Administración", Admin],
  ])("%s esconde «Nuevo movimiento» bajo md y ofrece cambiar el tema", (_name, Page, path, pattern) => {
    show(Page, path, pattern);
    const header = screen.getByRole("heading", { level: 1 }).closest("header")!;
    const button = [...header.querySelectorAll("button")].find((b) => b.textContent === "Nuevo movimiento");
    expect(button).toHaveClass("max-md:hidden");
    expect(within(header).getByRole("button", { name: "Cambiar a modo oscuro" })).toBeInTheDocument();
  });

  it.each<[string, ComponentType]>([
    ["Movimientos", Movements],
    ["Recurrentes", Recurring],
    ["Categorías", Categories],
  ])("%s pone las pestañas antes del título", (_name, Page) => {
    show(Page);
    const tabs = screen.getByRole("group", { name: "Secciones de movimientos" });
    const title = screen.getByRole("heading", { level: 1 });
    expect(tabs.compareDocumentPosition(title) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});
