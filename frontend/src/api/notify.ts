/**
 * Puente entre el interceptor de axios (que vive fuera de React) y el sistema
 * de toasts (que vive dentro). `api/client.tsx` no puede llamar a `useToast`,
 * así que App.tsx le inyecta la función con setErrorNotifier.
 */

type Notifier = (message: string) => void;

let notifier: Notifier | null = null;

/** La instala <ApiErrorBridge /> (App.tsx); null la desinstala al desmontar. */
export function setErrorNotifier(fn: Notifier | null) {
  notifier = fn;
}

export function notifyError(message: string) {
  notifier?.(message);
}

/**
 * Segundos de la cabecera Retry-After, o null si no vino / no es un número.
 * El backend siempre la manda en su forma numérica (segundos), tanto en el
 * backoff del login como en las cuotas de escritura.
 */
export function parseRetryAfter(error: unknown): number | null {
  const headers = (error as { response?: { headers?: Record<string, unknown> } })?.response?.headers;
  const raw = headers?.["retry-after"] ?? headers?.["Retry-After"];
  const seconds = Number(raw);
  return Number.isFinite(seconds) && seconds > 0 ? seconds : null;
}

/** Mensaje humano para un 429. Sin segundos, cae a un texto genérico. */
export function rateLimitMessage(seconds: number | null, action = "Demasiadas peticiones"): string {
  if (seconds === null) return `${action}. Espera un momento e inténtalo de nuevo.`;
  if (seconds < 60) return `${action}. Inténtalo de nuevo en ~${Math.ceil(seconds)} s.`;
  return `${action}. Inténtalo de nuevo en ~${Math.ceil(seconds / 60)} min.`;
}

/** Atajo: toma el error de axios y devuelve el mensaje ya formateado. */
export function rateLimitMessageFrom(error: unknown, action?: string): string {
  return rateLimitMessage(parseRetryAfter(error), action);
}

export function isRateLimited(error: unknown): boolean {
  return (error as { response?: { status?: number } })?.response?.status === 429;
}
