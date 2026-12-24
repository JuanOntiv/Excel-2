/**
 * Transporte del token de captcha.
 *
 * Va en una cabecera (`X-Captcha-Token`) y no en el cuerpo por dos motivos:
 * `POST /auth/login` es form-encoded (OAuth2PasswordRequestForm) y meterle un
 * campo obligaría a una dependencia de formulario a medida en el backend, y
 * `POST /users/register` comparte su schema Pydantic con validación y
 * respuesta. Una cabecera no toca ninguna de las dos cosas y es uniforme.
 *
 * CORS ya va con allow_headers=["*"], así que no hace falta tocar nada más.
 */
export const CAPTCHA_HEADER = "X-Captcha-Token";

/** Cabeceras a mezclar en una petición. Vacío si no hay token. */
export function withCaptcha(token?: string | null): Record<string, string> {
  return token ? { [CAPTCHA_HEADER]: token } : {};
}

/** Site key pública. Vacía => sin captcha (dev y CI funcionan sin configurar). */
export const TURNSTILE_SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY ?? "";

export const captchaConfigured = Boolean(TURNSTILE_SITE_KEY);
