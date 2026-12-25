import { useState } from "react";
import type { FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { isAxiosError } from "axios";
import { confirmRegistration, recoverAccount, registerRequest, resendVerification } from "../api/auth";
import { validatePasswordStrength, MIN_PASSWORD_LENGTH } from "../utils/password";
import { PasswordChecks } from "../components/common/PasswordChecks";
import { AuthLayout } from "../components/layout/AuthLayout";
import { Button } from "../components/ui/Button";
import { Field } from "../components/ui/Field";
import { fieldClass } from "../components/ui/fieldClass";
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

const LINK = "inline-flex min-h-11 items-center text-sm font-semibold text-ink underline";

export default function Register({ mode = "register" }: { mode?: Mode }) {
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
    <AuthLayout title={titles[mode]}>
      {submitted ? (
        <p role="status" className="text-sm">
          {isRecovery
            ? "Se actualizó tu contraseña y se cerraron tus sesiones anteriores."
            : "Si la solicitud corresponde a un registro disponible, recibirás un enlace para completar el alta. Revisa también el correo no deseado."}
        </p>
      ) : usesLink && !validLink ? (
        <p className="text-sm">
          {isRecovery
            ? "El enlace de recuperación no es válido. Solicita un enlace nuevo. Lo envía Administración."
            : "El enlace de verificación no es válido. Solicita un enlace nuevo."}
        </p>
      ) : (
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          {usesLink ? (
            <>
              {!isRecovery && (
                <Field label="Nombre">
                  {(props) => (
                    <input {...props} type="text" value={name} onChange={(e) => setName(e.target.value)} required maxLength={150} className={fieldClass} />
                  )}
                </Field>
              )}

              <div className="flex flex-col gap-2">
                <Field label={isRecovery ? "Nueva contraseña" : "Contraseña"}>
                  {(props) => (
                    <input
                      {...props}
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                      minLength={MIN_PASSWORD_LENGTH}
                      autoComplete="new-password"
                      className={fieldClass}
                    />
                  )}
                </Field>
                <PasswordChecks password={password} />
              </div>

              <Field
                label="Confirmar contraseña"
                error={confirmPassword.length > 0 && confirmPassword !== password ? "Las contraseñas no coinciden." : undefined}
              >
                {(props) => (
                  <input
                    {...props}
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                    minLength={MIN_PASSWORD_LENGTH}
                    autoComplete="new-password"
                    className={fieldClass}
                  />
                )}
              </Field>
            </>
          ) : (
            <>
              <Field label="Correo">
                {(props) => (
                  <input
                    {...props}
                    type="email"
                    value={mail}
                    onChange={(e) => setMail(e.target.value)}
                    required
                    maxLength={150}
                    autoComplete="email"
                    className={fieldClass}
                  />
                )}
              </Field>

              <CaptchaWidget action={mode} onToken={setCaptchaToken} resetSignal={captchaResetSignal} />
            </>
          )}

          {error && <p role="alert" className="text-sm font-semibold text-danger">{error}</p>}

          <Button type="submit" disabled={isSubmitting || captchaMissing} className="mt-2">
            {isSubmitting ? "Enviando…" : isRecovery ? "Guardar contraseña" : usesLink ? "Confirmar y crear cuenta" : "Enviar enlace"}
          </Button>
        </form>
      )}
      {!isRecovery && mode !== "resend" && (submitted || usesLink) && (
        <Link to="/resend-verification" className={`mt-3 ${LINK}`}>
          Solicitar otro enlace
        </Link>
      )}
      {mode === "resend" && (
        <Link to="/register" className={`mt-3 ${LINK}`}>
          Solicitar el registro
        </Link>
      )}

      <p className="mt-2 text-sm text-muted">
        ¿Ya tienes cuenta?{" "}
        <Link
          to={isRecovery && submitted ? "/login?session=password_changed" : "/login"}
          reloadDocument={isRecovery && submitted}
          className={LINK}
        >
          Iniciar sesión
        </Link>
      </p>
    </AuthLayout>
  );
}
