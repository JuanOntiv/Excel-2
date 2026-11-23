import { apiClient } from "./client";
import { withCaptcha } from "./captcha";
import type { TokenResponse } from "../types";

export async function loginRequest(
  mail: string,
  password: string,
  captchaToken?: string | null,
): Promise<TokenResponse> {
  const body = new URLSearchParams();
  body.append("username", mail); // el backend espera "username" aunque sea el mail
  body.append("password", password);

  // El captcha aquí es ESCALADO: el backend solo lo exige tras varios fallos
  // sobre esa cuenta, y avisa devolviendo `captcha_required: true` en el
  // cuerpo del 401 (ver pages/Login.tsx). Mientras no toque, se manda sin él.
  const { data } = await apiClient.post<TokenResponse>("/auth/login", body, {
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      ...withCaptcha(captchaToken),
    },
  });
  return data;
}

export async function refreshRequest(refresh_token: string): Promise<TokenResponse> {
  const { data } = await apiClient.post<TokenResponse>("/auth/refresh", { refresh_token });
  return data;
}

export async function logoutRequest(refresh_token: string): Promise<void> {
  await apiClient.post("/auth/logout", { refresh_token });
}

export async function registerRequest(
  name: string,
  mail: string,
  password: string,
  captchaToken?: string | null,
) {
  // El registro es el único endpoint que crea filas sin sesión, así que el
  // backend exige captcha SIEMPRE que esté configurado (a diferencia del
  // login). Si no hay site key, withCaptcha no añade nada y el backend
  // tampoco lo pide.
  const { data } = await apiClient.post(
    "/users/register",
    { name, mail, password },
    { headers: withCaptcha(captchaToken) },
  );
  return data;
}
