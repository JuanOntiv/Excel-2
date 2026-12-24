import { apiClient } from "./client";
import { withCaptcha } from "./captcha";
import type { TokenResponse, User } from "../types";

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

export async function registerRequest(mail: string, captchaToken?: string | null): Promise<void> {
  await apiClient.post("/users/register", { mail }, { headers: withCaptcha(captchaToken) });
}

export async function resendVerification(mail: string, captchaToken?: string | null): Promise<void> {
  await apiClient.post("/users/resend-verification", { mail }, { headers: withCaptcha(captchaToken) });
}

export async function confirmRegistration(token: string, name: string, password: string): Promise<User> {
  const { data } = await apiClient.post<User>("/users/verify-email", { token, name, password });
  return data;
}

export async function recoverAccount(token: string, newPassword: string): Promise<void> {
  await apiClient.post("/auth/recover-account", { token, new_password: newPassword });
}
