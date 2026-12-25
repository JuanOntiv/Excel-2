
import { isAxiosError } from "axios";
import { useState } from "react";
import type { FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../context/AuthContextValue";
import { AuthLayout } from "../components/layout/AuthLayout";
import { Button } from "../components/ui/Button";
import { Field } from "../components/ui/Field";
import { fieldClass } from "../components/ui/fieldClass";
import { CaptchaWidget } from "../components/CaptchaWidget";
import { captchaConfigured } from "../api/captcha";
import { isRateLimited, rateLimitMessageFrom } from "../api/notify";

const LINK = "inline-flex min-h-11 items-center text-sm font-semibold text-ink underline";

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  // El interceptor de axios redirige aquí con ?session=expired cuando el
  // refresh token deja de ser válido (ver api/client.tsx); Settings redirige
  // con ?session=password_changed tras un cambio de contraseña.
  const [searchParams] = useSearchParams();
  const emailVerified = searchParams.get("email") === "verified";
  const sessionParam = searchParams.get("session");
  // Ojo con el texto: la sesión NO caduca por inactividad. Dura mientras el
  // refresh token siga vivo (14 días, REFRESH_TOKEN_EXPIRE_DAYS) o hasta que algo lo revoque —cambio de
  // contraseña, cierre en todos los dispositivos, baja de la cuenta—, así que
  // culpar a la inactividad sería mentir sobre lo que pasó.
  const sessionNotice =
    sessionParam === "expired"
      ? "Tu sesión ya no es válida. Vuelve a iniciar sesión."
      : sessionParam === "password_changed"
        ? "Contraseña actualizada. Inicia sesión con tu nueva contraseña."
        : null;

  const [mail, setMail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  // El captcha en el login es escalado: no se monta de entrada, solo cuando el
  // backend contesta un 401 con `captcha_required: true` (tras varios fallos
  // sobre esa cuenta). Quien se equivoca una vez no ve nada.
  const [captchaRequired, setCaptchaRequired] = useState(false);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaResetSignal, setCaptchaResetSignal] = useState(0);

  const showCaptcha = captchaRequired && captchaConfigured;
  const captchaMissing = showCaptcha && !captchaToken;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);

    try {
      await login(mail, password, captchaToken);
      navigate("/dashboard");
    } catch (err) {
      if (isRateLimited(err)) {
        // El bloqueo es por cuenta y su duración crece con cada reincidencia,
        // así que el tiempo se toma siempre de Retry-After, no se asume fijo.
        // Los helpers de api/notify.ts son los mismos que usa el interceptor.
        setError(rateLimitMessageFrom(err, "Demasiados intentos fallidos para esta cuenta"));
      } else if (isAxiosError(err) && err.response?.status === 403) {
        setError("No se pudo verificar que eres una persona. Reintenta la verificación.");
      } else {
        setError("Correo o contraseña incorrectos.");
      }
      // El backend adjunta captcha_required al cuerpo del 401 en vez de
      // exponer un endpoint aparte: menos superficie, y un endpoint tendría
      // que responder igual para correos inexistentes para no filtrar cuáles
      // están registrados.
      if (isAxiosError(err) && err.response?.data?.captcha_required) setCaptchaRequired(true);
      // Token de un solo uso: gastado el intento, hay que pedir otro.
      setCaptchaToken(null);
      setCaptchaResetSignal((n) => n + 1);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <AuthLayout title="Iniciar sesión">
      {(sessionNotice || emailVerified) && !error && (
        <p className="mb-4 rounded-chip bg-chip px-3 py-2 text-sm">
          {sessionNotice ?? "Correo confirmado. Ya puedes iniciar sesión."}
        </p>
      )}

      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <Field label="Correo">
          {(props) => (
            <input {...props} type="email" value={mail} onChange={(e) => setMail(e.target.value)} required className={fieldClass} />
          )}
        </Field>
        <Field label="Contraseña">
          {(props) => (
            <input {...props} type="password" value={password} onChange={(e) => setPassword(e.target.value)} required className={fieldClass} />
          )}
        </Field>

        {showCaptcha && (
          <CaptchaWidget action="login" onToken={setCaptchaToken} resetSignal={captchaResetSignal} />
        )}

        {error && <p role="alert" className="text-sm font-semibold text-danger">{error}</p>}

        <Button type="submit" disabled={isSubmitting || captchaMissing} className="mt-2">
          {isSubmitting ? "Ingresando..." : "Iniciar sesión"}
        </Button>
      </form>

      <Link to="/resend-verification" className={`mt-3 ${LINK}`}>
        Reenviar enlace de verificación
      </Link>
      <p className="text-sm text-muted">
        ¿No tienes cuenta?{" "}
        <Link to="/register" className={LINK}>
          Crear cuenta
        </Link>
      </p>
    </AuthLayout>
  );
}
