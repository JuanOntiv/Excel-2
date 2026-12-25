import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import MockAdapter from "axios-mock-adapter";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apiClient } from "../src/api/client";
import Landing from "../src/pages/Landing";
import NotFound from "../src/pages/NotFound";
import Register from "../src/pages/Register";

const toggleTheme = vi.fn();
vi.mock("../src/context/ThemeContextValue", () => ({ useTheme: () => ({ theme: "light", toggleTheme }) }));
vi.mock("../src/api/captcha", async (importOriginal) => ({ ...(await importOriginal<object>()), captchaConfigured: true }));
vi.mock("../src/components/CaptchaWidget", () => ({
  CaptchaWidget: ({ onToken, resetSignal }: { onToken: (value: string) => void; resetSignal: number }) => (
    <button type="button" onClick={() => onToken(`token-${resetSignal}`)}>Resolver captcha</button>
  ),
}));

let mock: MockAdapter;
beforeEach(() => { mock = new MockAdapter(apiClient, { onNoMatch: "throwException" }); });
afterEach(() => { mock.restore(); vi.clearAllMocks(); });

const TOKEN = "a".repeat(43);

function show(ui: React.ReactNode, path = "/") {
  render(<MemoryRouter initialEntries={[path]}>{ui}</MemoryRouter>);
  return userEvent.setup();
}

const hrefs = (name: string) => screen.getAllByRole("link", { name }).map((a) => a.getAttribute("href"));

describe("portada", () => {
  it("presenta el titular, los datos de ejemplo y los accesos", () => {
    show(<Landing />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(/Tu dinero,\s*a tu ritmo/);
    expect(screen.getAllByText("Datos de ejemplo").length).toBeGreaterThan(1);
    expect(hrefs("Entrar")).toEqual(["/login"]);
    expect(hrefs("Crear cuenta")).toEqual(["/register"]);
    expect(hrefs("Crear cuenta gratis")).toEqual(["/register", "/register"]);
    expect(screen.getByText(/Lo que ves ya descuenta tus pagos fijos\./)).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent("tuyo de verdad");
  });

  it("deja cambiar el tema", async () => {
    const user = show(<Landing />);
    await user.click(screen.getByRole("button", { name: "Cambiar a modo oscuro" }));
    expect(toggleTheme).toHaveBeenCalled();
  });
});

describe("registro y recuperación", () => {
  it.each([
    ["confirm", "/verify-email"],
    ["recover", "/recover-account#token=corto"],
  ] as const)("sin token válido, el modo %s pide un enlace nuevo y no envía nada", (mode, path) => {
    show(<Register mode={mode} />, path);
    expect(screen.getByText(/Solicita un enlace nuevo\./)).toBeInTheDocument();
    expect(screen.queryByLabelText(/contraseña/i)).not.toBeInTheDocument();
    expect(mock.history.post).toHaveLength(0);
  });

  it("el alta manda el correo con el captcha y pide otro token si falla", async () => {
    mock.onPost("/users/register").replyOnce(403, {});
    const user = show(<Register />, "/register");
    await user.type(screen.getByLabelText("Correo"), "ana@example.com");
    expect(screen.getByRole("button", { name: "Enviar enlace" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Resolver captcha" }));
    await user.click(screen.getByRole("button", { name: "Enviar enlace" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("No se pudo completar la verificación de seguridad.");
    expect(mock.history.post[0].headers?.["X-Captcha-Token"]).toBe("token-0");
    expect(JSON.parse(mock.history.post[0].data)).toEqual({ mail: "ana@example.com" });
    await waitFor(() => expect(screen.getByRole("button", { name: "Enviar enlace" })).toBeDisabled());
  });

  it("completar el registro toma el token del fragmento y muestra el motivo del servidor", async () => {
    mock.onPost("/users/verify-email").replyOnce(400, { detail: "La contraseña es demasiado común." });
    const user = show(<Register mode="confirm" />, `/verify-email#token=${TOKEN}`);
    await user.type(screen.getByLabelText("Nombre"), "Ana");
    await user.type(screen.getByLabelText("Contraseña"), "Prueba#2026x");
    await user.type(screen.getByLabelText("Confirmar contraseña"), "Prueba#2026x");
    await user.click(screen.getByRole("button", { name: "Confirmar y crear cuenta" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("La contraseña es demasiado común.");
    expect(JSON.parse(mock.history.post[0].data)).toEqual({ token: TOKEN, name: "Ana", password: "Prueba#2026x" });
  });

  it("recuperar la cuenta envía la contraseña nueva y avisa", async () => {
    mock.onPost("/auth/recover-account").reply(204);
    const user = show(<Register mode="recover" />, `/recover-account#token=${TOKEN}`);
    await user.type(screen.getByLabelText("Nueva contraseña"), "Prueba#2026x");
    await user.type(screen.getByLabelText("Confirmar contraseña"), "Prueba#2026x");
    await user.click(screen.getByRole("button", { name: "Guardar contraseña" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Se actualizó tu contraseña");
    expect(JSON.parse(mock.history.post[0].data)).toEqual({ token: TOKEN, new_password: "Prueba#2026x" });
  });
});

describe("página no encontrada", () => {
  it("lo dice y lleva al inicio", () => {
    show(<NotFound />, "/nada");
    expect(screen.getByRole("heading", { name: "Aquí no hay nada" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ir a Inicio" })).toHaveAttribute("href", "/dashboard");
  });
});
