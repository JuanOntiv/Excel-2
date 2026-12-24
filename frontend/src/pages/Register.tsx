import { useState } from "react";
import type { FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Check, X, Moon, Sun } from "lucide-react";
import { isAxiosError } from "axios";
import { confirmRegistration, recoverAccount, registerRequest, resendVerification } from "../api/auth";
import { useTheme } from "../context/ThemeContextValue";
import { validatePasswordStrength, getPasswordChecks, MIN_PASSWORD_LENGTH } from "../utils/password";
import { Logo, Wordmark } from "../components/brand/Logo";
import { CaptchaWidget } from "../components/CaptchaWidget";
import { captchaConfigured } from "../api/captcha";
import { isRateLimited, rateLimitMessageFrom } from "../api/notify";

type Mode = "register" | "resend" | "confirm" | "recover";

const titles: Record<Mode, string> = {
  register: "Crear cuenta",
  resend: "Reenviar enlace",
  confirm: "Completar registro",
  recover: "Recuperar cuenta",
};

export default function Register({ mode = "register" }: { mode?: Mode }) {
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const { hash } = useLocation();
  const isRecovery = mode === "recover";
  const usesLink = mode === "confirm" || isRecovery;
  const token = new URLSearchParams(hash.slice(1)).get("token") ?? "";
  const validLink = /^[A-Za-z0-9_-]{43}$/.test(token);

  const [name, setName] = useState("");
  const [mail, setMail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  // Token de Turnstile. Si no hay site key configurada, el widget no se monta
  // y esto se queda en null; el backend tampoco exige captcha en ese caso.
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  // Los tokens son de un solo uso: tras un submit fallido hay que resetear el
  // widget o el siguiente intento se rechaza por duplicado.
  const [captchaResetSignal, setCaptchaResetSignal] = useState(0);

  const passwordChecks = getPasswordChecks(password);
  const captchaMissing = !usesLink && captchaConfigured && !captchaToken;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (usesLink) {
      const weakness = validatePasswordStrength(password);
      if (!validLink || weakness || password !== confirmPassword) {
        setError(!validLink ? "Solicita un enlace nuevo." : weakness ?? "Las contraseñas no coinciden.");
        return;
      }
    }

    if (captchaMissing) {
      setError("Completa la verificación de seguridad para continuar.");
      return;
    }

    setIsSubmitting(true);
    try {
      if (isRecovery) {
        await recoverAccount(token, password);
        setPassword("");
        setConfirmPassword("");
        setSubmitted(true);
        navigate("/recover-account", { replace: true });
      } else if (usesLink) {
        await confirmRegistration(token, name, password);
        navigate("/login?email=verified", { replace: true });
      } else {
        const send = mode === "resend" ? resendVerification : registerRequest;
        await send(mail, captchaToken);
        setSubmitted(true);
      }
    } catch (err) {
      const response = isAxiosError<{ detail?: string }>(err) ? err.response : undefined;
      const status = response?.status;
      const detail = response?.data?.detail;
      if (isRateLimited(err)) {
        setError(rateLimitMessageFrom(err));
      } else if (detail === "Verification email delivery is unavailable") {
        setError("El envío de correos de verificación no está disponible en este momento.");
      } else if (!usesLink && (status === 400 || status === 403 || status === 503)) {
        setError("No se pudo completar la verificación de seguridad. Inténtalo de nuevo.");
      } else if (!usesLink && status === 422) {
        setError("Introduce una dirección de correo válida.");
      } else if (isRecovery && detail === "Invalid or expired recovery link") {
        setError("El enlace venció o ya se usó. Pide un enlace nuevo a Administración.");
      } else if (usesLink && detail === "Invalid or expired verification link") {
        setError("El enlace venció o ya se usó. Solicita uno nuevo si aún no tienes cuenta.");
      } else if (usesLink && status === 400 && typeof detail === "string") {
        setError(detail);
      } else {
        setError("No se pudo completar la solicitud. Inténtalo de nuevo.");
      }
      setCaptchaToken(null);
      setCaptchaResetSignal((n) => n + 1);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-surface-light dark:bg-surface-dark text-ink-light dark:text-ink-dark px-4">
      <button
        onClick={toggleTheme}
        aria-label={theme === "dark" ? "Cambiar a modo claro" : "Cambiar a modo oscuro"}
        className={`fixed top-4 right-4 w-9 h-9 rounded-lg flex items-center justify-center transition ${
          theme === "dark"
            ? "bg-amber-500/15 text-amber-500 hover:bg-amber-500/25"
            : "bg-violet-500/15 text-violet-500 hover:bg-violet-500/25"
        }`}
      >
        {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
      </button>

      <div className="w-full max-w-sm">
        <Link to="/" className="flex flex-col items-center gap-2.5 mb-6">
          <Logo size={44} />
          <Wordmark />
        </Link>

        <div className="rounded-xl border border-line-light dark:border-line-dark bg-surface-elevated-light dark:bg-surface-elevated-dark p-6 sm:p-8">
          <h1 className="text-2xl font-semibold mb-6 text-center">{titles[mode]}</h1>

          {submitted ? (
            <p role="status" className="text-sm">
              {isRecovery
                ? "Se actualizó tu contraseña y se cerraron tus sesiones anteriores."
                : "Si la solicitud corresponde a un registro disponible, recibirás un enlace para completar el alta. Revisa también el correo no deseado."}
            </p>
          ) : usesLink && !validLink ? (
            <p className="text-sm">
              {isRecovery
                ? "El enlace de recuperación no es válido. Pide uno nuevo a Administración."
                : "El enlace de verificación no es válido. Solicita uno nuevo."}
            </p>
          ) : (
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
              {usesLink ? (
                <>
                  {!isRecovery && <div>
                    <label htmlFor="name" className="block text-sm font-medium mb-1">
                      Nombre
                    </label>
                    <input
                      id="name"
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      required
                      maxLength={150}
                      className="w-full px-3 py-2 rounded-lg border border-line-light dark:border-line-dark bg-surface-light dark:bg-surface-dark focus:outline-none focus:ring-2 focus:ring-accent"
                    />
                  </div>}

                  <div>
                    <label htmlFor="password" className="block text-sm font-medium mb-1">
                      {isRecovery ? "Nueva contraseña" : "Contraseña"}
                    </label>
                    <input
                      id="password"
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                      minLength={MIN_PASSWORD_LENGTH}
                      autoComplete="new-password"
                      className="w-full px-3 py-2 rounded-lg border border-line-light dark:border-line-dark bg-surface-light dark:bg-surface-dark focus:outline-none focus:ring-2 focus:ring-accent"
                    />
                    <ul className="mt-2 flex flex-col gap-1">
                      {passwordChecks.map((check) => (
                        <li
                          key={check.label}
                          className={`flex items-center gap-1.5 text-xs ${
                            check.met ? "text-positive" : "text-ink-muted-light dark:text-ink-muted-dark"
                          }`}
                        >
                          {check.met ? <Check size={13} className="shrink-0" /> : <X size={13} className="shrink-0" />}
                          {check.label}
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div>
                    <label htmlFor="confirmPassword" className="block text-sm font-medium mb-1">
                      Confirmar contraseña
                    </label>
                    <input
                      id="confirmPassword"
                      type="password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      required
                      minLength={MIN_PASSWORD_LENGTH}
                      autoComplete="new-password"
                      className="w-full px-3 py-2 rounded-lg border border-line-light dark:border-line-dark bg-surface-light dark:bg-surface-dark focus:outline-none focus:ring-2 focus:ring-accent"
                    />
                    {confirmPassword.length > 0 && confirmPassword !== password && (
                      <p className="mt-1 text-xs text-negative">Las contraseñas no coinciden.</p>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label htmlFor="mail" className="block text-sm font-medium mb-1">
                      Correo
                    </label>
                    <input
                      id="mail"
                      type="email"
                      value={mail}
                      onChange={(e) => setMail(e.target.value)}
                      required
                      maxLength={150}
                      autoComplete="email"
                      className="w-full px-3 py-2 rounded-lg border border-line-light dark:border-line-dark bg-surface-light dark:bg-surface-dark focus:outline-none focus:ring-2 focus:ring-accent"
                    />
                  </div>

                  <CaptchaWidget action={mode} onToken={setCaptchaToken} resetSignal={captchaResetSignal} />
                </>
              )}

              {error && <p role="alert" className="text-sm text-negative">{error}</p>}

              <button
                type="submit"
                disabled={isSubmitting || captchaMissing}
                className="mt-2 px-4 py-2 rounded-lg bg-accent text-white font-medium hover:opacity-90 transition disabled:opacity-50"
              >
                {isSubmitting ? "Enviando…" : isRecovery ? "Guardar contraseña" : usesLink ? "Confirmar y crear cuenta" : "Enviar enlace"}
              </button>
            </form>
          )}
          {!isRecovery && mode !== "resend" && (submitted || usesLink) && (
            <Link to="/resend-verification" className="mt-4 inline-block text-sm font-medium text-accent underline">
              Solicitar otro enlace
            </Link>
          )}
          {mode === "resend" && (
            <Link to="/register" className="mt-4 inline-block text-sm font-medium text-accent underline">
              Solicitar el registro
            </Link>
          )}
        </div>

        <p className="text-sm text-ink-muted-light dark:text-ink-muted-dark mt-6 text-center">
          ¿Ya tienes cuenta?{" "}
          <Link
            to={isRecovery && submitted ? "/login?session=password_changed" : "/login"}
            reloadDocument={isRecovery && submitted}
            className="font-medium text-accent underline"
          >
            Iniciar sesión
          </Link>
        </p>
      </div>
    </div>
  );
}
