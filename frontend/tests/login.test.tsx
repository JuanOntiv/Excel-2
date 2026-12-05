import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import MockAdapter from "axios-mock-adapter";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apiClient } from "../src/api/client";
import { AuthProvider } from "../src/context/AuthContext";
import Login from "../src/pages/Login";

vi.mock("../src/context/ThemeContextValue", () => ({ useTheme: () => ({ theme: "light", toggleTheme: vi.fn() }) }));
vi.mock("../src/api/captcha", async (importOriginal) => ({ ...(await importOriginal<object>()), captchaConfigured: true }));
vi.mock("../src/components/CaptchaWidget", () => ({
  CaptchaWidget: ({ onToken, resetSignal }: { onToken: (value: string) => void; resetSignal: number }) => (
    <button type="button" onClick={() => onToken(`token-${resetSignal}`)}>Resolver captcha</button>
  ),
}));

let mock: MockAdapter;
beforeEach(() => { mock = new MockAdapter(apiClient, { onNoMatch: "throwException" }); });
afterEach(() => mock.restore());

function renderLogin() {
  render(<MemoryRouter initialEntries={["/login"]}><AuthProvider><Routes>
    <Route path="/login" element={<Login />} />
    <Route path="/dashboard" element={<p>Resumen de prueba</p>} />
  </Routes></AuthProvider></MemoryRouter>);
}

async function fillLogin(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText("Correo"), "persona@example.com");
  await user.type(screen.getByLabelText("Contraseña"), "password de prueba");
  await user.click(screen.getByRole("button", { name: "Iniciar sesión" }));
}

describe("inicio de sesión", () => {
  it("envía credenciales codificadas, carga el perfil y navega", async () => {
    mock.onPost("/auth/login").reply(200, { access_token: "access", refresh_token: "refresh", token_type: "bearer" });
    mock.onGet("/users/me").reply(200, { id: "u1", mail: "persona@example.com", name: "Persona" });
    mock.onPost("/recurring-transactions/execute-pending").reply(200, { executed: 0 });
    renderLogin();
    await fillLogin(userEvent.setup());
    expect(await screen.findByText("Resumen de prueba")).toBeInTheDocument();
    const request = mock.history.post.find((item) => item.url === "/auth/login")!;
    const body = new URLSearchParams(request.data);
    expect(body.get("username")).toBe("persona@example.com");
    expect(body.get("password")).toBe("password de prueba");
    expect(request.headers?.["Content-Type"]).toContain("application/x-www-form-urlencoded");
    expect(localStorage.getItem("access_token")).toBe("access");
    expect(localStorage.getItem("refresh_token")).toBe("refresh");
  });

  it("muestra el error de credenciales y exige un token nuevo cuando se pide captcha", async () => {
    mock.onPost("/auth/login").replyOnce(401, { captcha_required: true }).onPost("/auth/login").replyOnce(403, {});
    renderLogin();
    const user = userEvent.setup();
    await fillLogin(user);
    expect(await screen.findByText("Correo o contraseña incorrectos.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Iniciar sesión" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Resolver captcha" }));
    await user.click(screen.getByRole("button", { name: "Iniciar sesión" }));
    expect(await screen.findByText("No se pudo verificar que eres una persona. Reintenta la verificación.")).toBeInTheDocument();
    expect(mock.history.post[1].headers?.["X-Captcha-Token"]).toBe("token-1");
    await waitFor(() => expect(screen.getByRole("button", { name: "Iniciar sesión" })).toBeDisabled());
    expect(localStorage.getItem("access_token")).toBeNull();
  });
});
