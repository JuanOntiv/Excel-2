import { useState } from "react";
import type { FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Check, X, Moon, Sun } from "lucide-react";
import { registerRequest } from "../api/auth";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
import { validatePasswordStrength, getPasswordChecks, MIN_PASSWORD_LENGTH } from "../utils/password";
import { Logo, Wordmark } from "../components/brand/Logo";
import { CaptchaWidget } from "../components/CaptchaWidget";
import { captchaConfigured } from "../api/captcha";
import { isRateLimited, rateLimitMessageFrom } from "../api/notify";

export default function Register() {
  const { login } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();

  const [name, setName] = useState("");
  const [mail, setMail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  // Token de Turnstile. Si no hay site key configurada, el widget no se monta
  // y esto se queda en null; el backend tampoco exige captcha en ese caso.
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  // Los tokens son de un solo uso: tras un submit fallido hay que resetear el
  // widget o el siguiente intento se rechaza por duplicado.
  const [captchaResetSignal, setCaptchaResetSignal] = useState(0);

  const passwordChecks = getPasswordChecks(password);
  const captchaMissing = captchaConfigured && !captchaToken;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const weakness = validatePasswordStrength(password);
    if (weakness) {
      setError(weakness);
      return;
    }

    if (password !== confirmPassword) {
      setError("Las contraseñas no coinciden.");
      return;
    }

    if (captchaMissing) {
      setError("Completa la verificación de seguridad para continuar.");
      return;
    }

    setIsSubmitting(true);

    try {
      await registerRequest(name, mail, password, captchaToken);
      // Registrado con éxito -> lo logeamos directo para no pedirle el formulario dos veces
      await login(mail, password);
      navigate("/dashboard");
    } catch (err: any) {
      const status = err?.response?.status;
      const detail = err?.response?.data?.detail;
      if (isRateLimited(err)) {
        // El registro está limitado por IP (3/hora por defecto). Sin este caso
        // el usuario veía "no se pudo crear la cuenta" y volvía a intentarlo.
        setError(rateLimitMessageFrom(err, "Demasiados registros desde esta conexión"));
      } else if (status === 403 || status === 503) {
        setError("No se pudo verificar que eres una persona. Reintenta la verificación.");
      } else if (status === 400) {
        // El backend rechaza también contraseñas demasiado comunes o que
        // contienen el nombre/correo, y manda el motivo en `detail`. Antes todo
        // 400 se traducía a "ese correo ya está registrado", que en esos casos
        // era sencillamente falso.
        setError(
          detail === "Email already registered"
            ? "Ese correo ya está registrado."
            : (detail ?? "No se pudo crear la cuenta. Intenta de nuevo.")
        );
      } else {
        setError("No se pudo crear la cuenta. Intenta de nuevo.");
      }
      // Un token gastado no vale para el reintento, haya fallado por lo que
      // haya fallado.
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
          <h1 className="text-2xl font-semibold mb-6 text-center">Crear cuenta</h1>

          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <div>
              <label htmlFor="name" className="block text-sm font-medium mb-1">
                Nombre
              </label>
              <input
                id="name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                className="w-full px-3 py-2 rounded-lg border border-line-light dark:border-line-dark bg-surface-light dark:bg-surface-dark focus:outline-none focus:ring-2 focus:ring-accent"
              />
            </div>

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
                className="w-full px-3 py-2 rounded-lg border border-line-light dark:border-line-dark bg-surface-light dark:bg-surface-dark focus:outline-none focus:ring-2 focus:ring-accent"
              />
            </div>

            <div>
              <label htmlFor="password" className="block text-sm font-medium mb-1">
                Contraseña
              </label>
              <input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={MIN_PASSWORD_LENGTH}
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
                className="w-full px-3 py-2 rounded-lg border border-line-light dark:border-line-dark bg-surface-light dark:bg-surface-dark focus:outline-none focus:ring-2 focus:ring-accent"
              />
              {confirmPassword.length > 0 && confirmPassword !== password && (
                <p className="mt-1 text-xs text-negative">Las contraseñas no coinciden.</p>
              )}
            </div>

            <CaptchaWidget action="register" onToken={setCaptchaToken} resetSignal={captchaResetSignal} />

            {error && <p className="text-sm text-negative">{error}</p>}

            <button
              type="submit"
              disabled={isSubmitting || captchaMissing}
              className="mt-2 px-4 py-2 rounded-lg bg-accent text-white font-medium hover:opacity-90 transition disabled:opacity-50"
            >
              {isSubmitting ? "Creando cuenta..." : "Crear cuenta"}
            </button>
          </form>
        </div>

        <p className="text-sm text-ink-muted-light dark:text-ink-muted-dark mt-6 text-center">
          ¿Ya tienes cuenta?{" "}
          <Link to="/login" className="font-medium text-accent underline">
            Iniciar sesión
          </Link>
        </p>
      </div>
    </div>
  );
}
