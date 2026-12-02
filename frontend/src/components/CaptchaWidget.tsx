import { useEffect, useLayoutEffect, useRef } from "react";
import { useTheme } from "../context/ThemeContextValue";
import { TURNSTILE_SITE_KEY, captchaConfigured } from "../api/captcha";

/**
 * Widget de Cloudflare Turnstile.
 *
 * Se integra por <script> + render explícito, sin dependencia npm: es una sola
 * etiqueta y un par de llamadas, y añadir un paquete solo para envolverlas no
 * compensa (coherente con cómo está montado el resto del repo).
 *
 * Si VITE_TURNSTILE_SITE_KEY está vacía no renderiza nada y avisa con
 * onToken(null): dev y CI funcionan sin configurar nada, igual que el backend
 * con CAPTCHA_ENABLED=false.
 */

declare global {
  interface Window {
    turnstile?: {
      render: (el: HTMLElement, options: Record<string, unknown>) => string;
      reset: (widgetId?: string) => void;
      remove: (widgetId?: string) => void;
    };
  }
}

const SCRIPT_SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

// Promesa cacheada a nivel de módulo: si dos formularios montan el widget en la
// misma sesión, el <script> se pide UNA vez.
let scriptPromise: Promise<void> | null = null;

function loadTurnstile(): Promise<void> {
  if (window.turnstile) return Promise.resolve();
  if (scriptPromise) return scriptPromise;

  scriptPromise = new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      // Se limpia para que un fallo de red no deje la promesa rechazada
      // cacheada para siempre: el siguiente montaje vuelve a intentarlo.
      scriptPromise = null;
      reject(new Error("No se pudo cargar Turnstile"));
    };
    document.head.appendChild(script);
  });
  return scriptPromise;
}

interface Props {
  /** Recibe el token resuelto, o null si expiró, falló o no hay site key. */
  onToken: (token: string | null) => void;
  /** Etiqueta del contexto ("login", "register"), útil en las analíticas de Cloudflare. */
  action?: string;
  /**
   * Cambiar este valor resetea el widget. Los tokens de Turnstile son de UN
   * SOLO USO: tras un submit fallido hay que pedir uno nuevo o el siguiente
   * intento se rechaza con "timeout-or-duplicate". Es EL error clásico de
   * integración, y por eso se expone de forma explícita.
   */
  resetSignal?: number;
}

export function CaptchaWidget({ onToken, action, resetSignal = 0 }: Props) {
  const { theme } = useTheme();
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetIdRef = useRef<string | null>(null);
  // En una ref para que cambiar el callback no vuelva a montar el widget.
  const onTokenRef = useRef(onToken);
  useLayoutEffect(() => {
    onTokenRef.current = onToken;
  }, [onToken]);

  useEffect(() => {
    if (!captchaConfigured) {
      onTokenRef.current(null);
      return;
    }

    let cancelled = false;

    loadTurnstile()
      .then(() => {
        if (cancelled || !containerRef.current || !window.turnstile) return;
        widgetIdRef.current = window.turnstile.render(containerRef.current, {
          sitekey: TURNSTILE_SITE_KEY,
          action,
          theme,
          callback: (token: string) => onTokenRef.current(token),
          // Un token caducado es tan inútil como no tenerlo: hay que avisar
          // para que el formulario vuelva a bloquear el submit.
          "expired-callback": () => onTokenRef.current(null),
          "error-callback": () => onTokenRef.current(null),
        });
      })
      .catch(() => {
        // Sin widget no hay token. El backend decide qué hacer con eso: en el
        // login deja pasar (fail-open), en el registro no.
        if (!cancelled) onTokenRef.current(null);
      });

    return () => {
      cancelled = true;
      if (widgetIdRef.current && window.turnstile) {
        window.turnstile.remove(widgetIdRef.current);
        widgetIdRef.current = null;
      }
    };
    // theme entra en deps a propósito: Turnstile fija el tema al renderizar,
    // así que cambiar de claro a oscuro exige volver a montar el widget.
  }, [action, theme]);

  useEffect(() => {
    if (!resetSignal) return;
    if (widgetIdRef.current && window.turnstile) {
      window.turnstile.reset(widgetIdRef.current);
      onTokenRef.current(null);
    }
  }, [resetSignal]);

  if (!captchaConfigured) return null;

  return <div ref={containerRef} className="flex justify-center" />;
}
