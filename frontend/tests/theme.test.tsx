import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ThemeToggle } from "../src/components/common/ThemeToggle";
import { AccountMenu } from "../src/components/layout/AccountMenu";
import { AuthContext } from "../src/context/AuthContextValue";
import { ThemeProvider } from "../src/context/ThemeContext";

function show() {
  render(
    <AuthContext.Provider value={{ user: null, isLoading: false, login: vi.fn(), logout: vi.fn(), refreshUser: vi.fn() }}>
      <MemoryRouter>
        <ThemeProvider>
          <ThemeToggle />
          <AccountMenu placement="sidebar" />
        </ThemeProvider>
      </MemoryRouter>
    </AuthContext.Provider>,
  );
  return userEvent.setup();
}

function mockBrowser(reduce: boolean) {
  const start = vi.fn((update: () => void) => {
    update();
    return { ready: Promise.reject(new Error("omitida")) };
  });
  Object.defineProperty(document, "startViewTransition", { value: start, configurable: true });
  vi.stubGlobal("matchMedia", () => ({ matches: reduce }));
  return start;
}

const isDark = () => document.documentElement.classList.contains("dark");

afterEach(() => {
  Reflect.deleteProperty(document, "startViewTransition");
  document.documentElement.removeAttribute("style");
  document.documentElement.classList.remove("dark");
});

describe("cambio de tema", () => {
  it("el botón y el menú de la cuenta van sincronizados, también sin soporte de animación", async () => {
    const user = show();
    await user.click(screen.getByRole("button", { name: /^Cuenta de/ }));
    await user.click(screen.getByRole("button", { name: "Cambiar a modo oscuro" }));
    expect(isDark()).toBe(true);
    expect(localStorage.getItem("theme")).toBe("dark");
    await user.click(screen.getByRole("button", { name: /^Cuenta de/ }));
    await user.click(screen.getByRole("button", { name: "Modo claro" }));
    expect(isDark()).toBe(false);
    expect(screen.getByRole("button", { name: "Cambiar a modo oscuro" })).toBeInTheDocument();
  });

  it("abre el tema nuevo desde el centro del botón pulsado", async () => {
    const start = mockBrowser(false);
    const user = show();
    const button = screen.getByRole("button", { name: "Cambiar a modo oscuro" });
    button.getBoundingClientRect = () => new DOMRect(100, 10, 44, 44);
    await user.click(button);
    expect(start).toHaveBeenCalledOnce();
    expect(isDark()).toBe(true);
    expect(document.documentElement.style.getPropertyValue("--reveal-x")).toBe("122px");
    expect(document.documentElement.style.getPropertyValue("--reveal-y")).toBe("32px");
  });

  it("con «reducir movimiento» cambia sin animación", async () => {
    const start = mockBrowser(true);
    const user = show();
    await user.click(screen.getByRole("button", { name: "Cambiar a modo oscuro" }));
    expect(start).not.toHaveBeenCalled();
    expect(isDark()).toBe(true);
  });
});
