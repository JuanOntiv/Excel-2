import { useState } from "react";
import type { FormEvent } from "react";
import { isAxiosError } from "axios";
import { X } from "lucide-react";
import { resetUserPassword } from "../../api/admin";
import { validatePasswordStrength, PASSWORD_REQUIREMENTS, MIN_PASSWORD_LENGTH } from "../../utils/password";
import { useConfirm } from "../../context/ConfirmContextValue";
import { isRateLimited, rateLimitMessageFrom } from "../../api/notify";
import type { User } from "../../types";

interface Props {
  user: User;
  onClose: () => void;
  onDone: () => void;
}

// Modal para que un admin fije una nueva contrasena a un usuario. No pide la
// contrasena del usuario afectado (para eso esta la de Settings), pero SI la
// del propio admin: es un step-up, porque con un access token de admin robado
// esta ruta bastaba para apoderarse de cualquier cuenta del sistema.
// El backend revoca las sesiones del usuario al aplicarla.
export function ResetPasswordModal({ user, onClose, onDone }: Props) {
  const askConfirmation = useConfirm();
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const weakness = validatePasswordStrength(newPassword);
    if (weakness) {
      setError(weakness);
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Las contraseñas no coinciden.");
      return;
    }

    // Faltaba: era la unica accion destructiva del panel de admin sin
    // confirmacion, y cierra todas las sesiones de la persona afectada.
    const ok = await askConfirmation({
      message: `¿Restablecer la contraseña de ${user.name}? Se cerrarán todas sus sesiones y tendrá que usar la nueva contraseña.`,
      confirmLabel: "Restablecer",
      tone: "danger",
    });
    if (!ok) return;

    setIsSubmitting(true);
    try {
      await resetUserPassword(user.id, newPassword, adminPassword);
      onDone();
      onClose();
    } catch (err) {
      const detail = isAxiosError(err) ? err.response?.data?.detail : undefined;
      if (isRateLimited(err)) {
        // Las acciones de admin van en el tier SENSITIVE, mucho mas estrecho.
        setError(rateLimitMessageFrom(err, "Demasiadas acciones seguidas"));
      } else if (isAxiosError(err) && err.response?.status === 400) {
        setError(
          detail === "Current password is incorrect"
            ? "Tu contraseña de administrador es incorrecta."
            : (detail ?? "No se pudo restablecer la contraseña.")
        );
      } else {
        setError("No se pudo restablecer la contraseña.");
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  const inputClass =
    "w-full px-3 py-2 rounded-lg border border-line-light dark:border-line-dark bg-transparent focus:outline-none focus:ring-2 focus:ring-accent";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
      <div className="w-full max-w-md rounded-xl bg-surface-elevated-light dark:bg-surface-elevated-dark border border-line-light dark:border-line-dark p-6">
        <div className="flex items-center justify-between mb-1">
          <h2 className="text-lg font-semibold text-ink-light dark:text-ink-dark">Restablecer contraseña</h2>
          <button onClick={onClose} className="text-ink-muted-light dark:text-ink-muted-dark">
            <X size={18} />
          </button>
        </div>
        <p className="text-sm text-ink-muted-light dark:text-ink-muted-dark mb-4">
          Para <span className="font-medium text-ink-light dark:text-ink-dark">{user.name}</span> ({user.mail}).
          Cerrará todas sus sesiones activas.
        </p>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div>
            <label className="block text-sm font-medium mb-1 text-ink-light dark:text-ink-dark">Nueva contraseña</label>
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              minLength={MIN_PASSWORD_LENGTH}
              required
              autoFocus
              className={inputClass}
            />
            <p className="mt-1 text-xs text-ink-muted-light dark:text-ink-muted-dark">{PASSWORD_REQUIREMENTS}</p>
          </div>
          <div>
            <label className="block text-sm font-medium mb-1 text-ink-light dark:text-ink-dark">Confirmar contraseña</label>
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
              className={inputClass}
            />
          </div>

          <div className="pt-3 border-t border-line-light dark:border-line-dark">
            <label className="block text-sm font-medium mb-1 text-ink-light dark:text-ink-dark">
              Tu contraseña de administrador
            </label>
            <input
              type="password"
              value={adminPassword}
              onChange={(e) => setAdminPassword(e.target.value)}
              required
              autoComplete="current-password"
              className={inputClass}
            />
            <p className="mt-1 text-xs text-ink-muted-light dark:text-ink-muted-dark">
              Se pide para confirmar que eres tú quien ejecuta la acción.
            </p>
          </div>

          {error && <p className="text-sm text-negative">{error}</p>}

          <div className="flex gap-3 mt-2">
            <button type="button" onClick={onClose} className="flex-1 px-4 py-2 rounded-lg border border-line-light dark:border-line-dark text-ink-light dark:text-ink-dark">
              Cancelar
            </button>
            <button type="submit" disabled={isSubmitting} className="flex-1 px-4 py-2 rounded-lg bg-accent text-white font-medium hover:opacity-90 disabled:opacity-50">
              {isSubmitting ? "Aplicando..." : "Restablecer"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
