import { useState } from "react";
import type { FormEvent } from "react";
import { isAxiosError } from "axios";
import { requestAccountRecovery } from "../../api/admin";
import { isRateLimited, rateLimitMessageFrom } from "../../api/notify";
import type { User } from "../../types";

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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink-light/40 px-4">
      <div role="dialog" aria-modal="true" aria-labelledby="recovery-title" className="w-full max-w-md rounded-xl bg-surface-elevated-light dark:bg-surface-elevated-dark border border-line-light dark:border-line-dark p-6">
        <h2 id="recovery-title" className="text-lg font-semibold">Enviar enlace de recuperación</h2>
        <p className="mt-1 mb-4 text-sm text-ink-muted-light dark:text-ink-muted-dark">
          El enlace se enviará a {user.mail} y vencerá en 30 minutos.
        </p>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div>
            <label htmlFor="recovery-admin-password" className="block text-sm font-medium mb-1">
              Tu contraseña de administrador
            </label>
            <input
              id="recovery-admin-password"
              type="password"
              value={adminPassword}
              onChange={(event) => setAdminPassword(event.target.value)}
              autoComplete="current-password"
              autoFocus
              required
              className="w-full px-3 py-2 rounded-lg border border-line-light dark:border-line-dark bg-transparent focus:outline-none focus:ring-2 focus:ring-accent"
            />
          </div>
          {error && <p role="alert" className="text-sm text-negative">{error}</p>}
          <div className="flex gap-3">
            <button type="button" onClick={onClose} disabled={isSubmitting} className="flex-1 px-4 py-2 rounded-lg border border-line-light dark:border-line-dark disabled:opacity-50">
              Cancelar
            </button>
            <button type="submit" disabled={isSubmitting} className="flex-1 px-4 py-2 rounded-lg bg-accent text-white font-medium disabled:opacity-50">
              {isSubmitting ? "Enviando…" : "Enviar enlace"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
