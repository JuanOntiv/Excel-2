import { apiClient } from "./client";
import type { User } from "../types";

export async function updateProfile(payload: Partial<{ name: string; mail: string; password: string; avatar_key: string | null }>) {
  const { data } = await apiClient.patch<User>("/users/me", payload);
  return data;
}

/**
 * Da de baja la cuenta. Exige la contraseña actual (step-up): antes bastaba un
 * DELETE, así que una sesión secuestrada podía tumbar la cuenta sin más. Un
 * captcha no serviría aquí — quien tiene la sesión también lo resolvería.
 *
 * DELETE con cuerpo: axios lo manda en `data`, no como segundo argumento.
 */
export async function deactivateAccount(currentPassword: string) {
  await apiClient.delete("/users/me", { data: { current_password: currentPassword } });
}

export async function changePassword(payload: { current_password: string; new_password: string }) {
  const { data } = await apiClient.post<{ message: string }>("/users/me/change-password", payload);
  return data;
}

export async function logoutAllDevices() {
  const { data } = await apiClient.post<{ message: string }>("/users/me/logout-all");
  return data;
}
