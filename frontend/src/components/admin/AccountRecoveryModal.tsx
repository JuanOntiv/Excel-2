import { useState } from "react";
import type { FormEvent } from "react";
import { isAxiosError } from "axios";
import { requestAccountRecovery } from "../../api/admin";
import { isRateLimited, rateLimitMessageFrom } from "../../api/notify";
import type { User } from "../../types";
import { Button } from "../ui/Button";
import { Dialog } from "../ui/Dialog";
import { Field } from "../ui/Field";
import { fieldClass } from "../ui/fieldClass";

interface Props {
  user: User;
  onClose: () => void;
  onDone: () => void;
}

export function AccountRecoveryModal({ user, onClose, onDone }: Props) {
  const [adminPassword, setAdminPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      await requestAccountRecovery(user.id, adminPassword);
      onDone();
      onClose();
    } catch (err) {
      const status = isAxiosError(err) ? err.response?.status : undefined;
      if (isRateLimited(err)) {
        setError(rateLimitMessageFrom(err, "Demasiadas acciones seguidas"));
      } else if (status === 400) {
        setError("Tu contraseña de administrador es incorrecta.");
      } else if (status === 409) {
        setError("La cuenta requiere un correo verificado.");
      } else if (status === 503) {
        setError("El envío de correos no está disponible. Inténtalo de nuevo.");
      } else {
        setError("No se pudo enviar el enlace de recuperación.");
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    // Mientras se envía no se puede cerrar, ni con Escape ni con la X.
    <Dialog title="Enviar enlace de recuperación" onClose={isSubmitting ? () => {} : onClose}>
      <p className="mb-4 text-sm text-muted">El enlace se enviará a {user.mail} y vencerá en 30 minutos.</p>
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <Field label="Tu contraseña de administrador">
          {(props) => (
            <input
              {...props}
              type="password"
              value={adminPassword}
              onChange={(event) => setAdminPassword(event.target.value)}
              autoComplete="current-password"
              autoFocus
              required
              className={fieldClass}
            />
          )}
        </Field>
        {error && <p role="alert" className="text-sm font-semibold text-danger">{error}</p>}
        <div className="grid grid-cols-2 gap-3">
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>Cancelar</Button>
          <Button type="submit" disabled={isSubmitting}>{isSubmitting ? "Enviando…" : "Enviar enlace"}</Button>
        </div>
      </form>
    </Dialog>
  );
}
