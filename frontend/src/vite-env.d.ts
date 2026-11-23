/// <reference types="vite/client" />

/**
 * Tipado de las variables de entorno del bundle. Sin esto,
 * `import.meta.env.VITE_*` es `any` y un typo (VITE_API_UR) no lo detecta
 * nadie hasta que la app apunta a localhost en producción.
 *
 * Solo variables con prefijo VITE_: Vite no expone las demás al cliente, y
 * como se inyectan en tiempo de build acaban en el JavaScript servido — nada
 * secreto puede vivir aquí.
 *
 * `ImportMeta` no se redeclara: ya viene de vite/client, y esta interfaz se
 * fusiona con la suya.
 */
interface ImportMetaEnv {
  /** URL base del backend. Vacía => http://localhost:8000 (ver api/client.tsx). */
  readonly VITE_API_URL?: string;
  /** Site key pública de Turnstile. Vacía => sin captcha (dev/CI). */
  readonly VITE_TURNSTILE_SITE_KEY?: string;
}
