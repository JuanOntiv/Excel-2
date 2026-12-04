import { useState } from "react";
import type { FormEvent } from "react";
import { isAxiosError } from "axios";
import { useNavigate } from "react-router-dom";
import { Check, X, Sun, Moon, ShieldCheck } from "lucide-react";
import { useAuth } from "../context/AuthContextValue";
import { useTheme } from "../context/ThemeContextValue";
import { useConfirm } from "../context/ConfirmContextValue";
import { useToast } from "../context/ToastContextValue";
import { updateProfile, deactivateAccount, changePassword, logoutAllDevices } from "../api/users";
import { NotificationBell } from "../components/notifications/NotificationBell";
import { validatePasswordStrength, getPasswordChecks, PASSWORD_REQUIREMENTS, MIN_PASSWORD_LENGTH } from "../utils/password";
import { isRateLimited, rateLimitMessageFrom } from "../api/notify";

export default function Settings() {
  const { user, refreshUser, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { toast } = useToast();
  const confirm = useConfirm();
  const navigate = useNavigate();

  const [name, setName] = useState(user?.name ?? "");
  const [mail, setMail] = useState(user?.mail ?? "");
  const [profileError, setProfileError] = useState<string | null>(null);
  const [isSavingProfile, setIsSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [isSavingPassword, setIsSavingPassword] = useState(false);

  const [isDeactivating, setIsDeactivating] = useState(false);
  // Step-up para la baja de cuenta: el backend exige la contraseña actual, así
  // que hay que pedirla antes. El campo solo aparece al pulsar el botón, para
  // no dejar un input de contraseña suelto en la zona de peligro.
  const [showDeactivateForm, setShowDeactivateForm] = useState(false);
  const [deactivatePassword, setDeactivatePassword] = useState("");
  const [deactivateError, setDeactivateError] = useState<string | null>(null);
  const [isLoggingOutAll, setIsLoggingOutAll] = useState(false);

  async function handleProfileSubmit(e: FormEvent) {
    e.preventDefault();
    setProfileError(null);
    setIsSavingProfile(true);
    try {
      await updateProfile({ name, mail });
      await refreshUser();
      toast.success("Perfil actualizado.");
    } catch (err) {
      if (isAxiosError(err) && err.response?.status === 400) {
        setProfileError("Ese correo ya está en uso.");
      } else {
        setProfileError("No se pudo actualizar el perfil.");
      }
    } finally {
      setIsSavingProfile(false);
    }
  }

  async function handlePasswordSubmit(e: FormEvent) {
    e.preventDefault();
    setPasswordError(null);

    const weakness = validatePasswordStrength(newPassword);
    if (weakness) {
      setPasswordError(weakness);
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError("Las contraseñas no coinciden.");
      return;
    }

    setIsSavingPassword(true);
    try {
      await changePassword({ current_password: currentPassword, new_password: newPassword });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      // Cambiar la contraseña revoca TODOS los refresh tokens en el backend,
      // incluido el de esta pestaña (ver routes/users.py). Hay que salir de
      // forma limpia: si nos quedáramos aquí, la app parecería funcionar hasta
      // que el access token caducara y entonces empezaría a fallar todo sin
      // explicación. El aviso se muestra ya en /login.
      await logout();
      navigate("/login?session=password_changed");
    } catch (err) {
      const detail = isAxiosError(err) ? err.response?.data?.detail : undefined;
      if (isRateLimited(err)) {
        // Los cambios de contraseña van en el tier SENSITIVE (5 cada 5 min por
        // defecto), mucho más estrecho que el resto de escrituras.
        setPasswordError(rateLimitMessageFrom(err, "Demasiados intentos"));
      } else if (isAxiosError(err) && err.response?.status === 400) {
        // El 400 tanto puede ser "la actual no coincide" como una política de
        // contraseña incumplida (común, o contiene tu nombre/correo). El
        // backend manda el motivo; asumir siempre lo primero era engañoso.
        setPasswordError(
          detail === "Current password is incorrect"
            ? "La contraseña actual es incorrecta."
            : (detail ?? "No se pudo actualizar la contraseña.")
        );
      } else {
        setPasswordError("No se pudo actualizar la contraseña.");
      }
    } finally {
      setIsSavingPassword(false);
    }
  }

  async function handleLogoutAllDevices() {
    const ok = await confirm({
      message: "¿Cerrar sesión en todos los dispositivos? Tendrás que volver a iniciar sesión aquí y en cualquier otro lugar donde estés conectado.",
      tone: "danger",
    });
    if (!ok) return;
    setIsLoggingOutAll(true);
    try {
      await logoutAllDevices();
      await logout();
      navigate("/");
    } catch {
      toast.error("No se pudo cerrar sesión en todos los dispositivos.");
      setIsLoggingOutAll(false);
    }
  }

  async function handleDeactivate(e: FormEvent) {
    e.preventDefault();
    setDeactivateError(null);

    const ok = await confirm({
      message: "¿Desactivar tu cuenta? Podrás recuperarla contactando soporte, pero perderás acceso inmediato.",
      tone: "danger",
    });
    if (!ok) return;

    setIsDeactivating(true);
    try {
      await deactivateAccount(deactivatePassword);
      await logout();
      navigate("/");
    } catch (err) {
      if (isRateLimited(err)) {
        setDeactivateError(rateLimitMessageFrom(err, "Demasiados intentos"));
      } else if (isAxiosError(err) && err.response?.status === 400) {
        setDeactivateError("La contraseña es incorrecta.");
      } else {
        toast.error("No se pudo desactivar la cuenta.");
      }
      setIsDeactivating(false);
    }
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-semibold text-ink-light dark:text-ink-dark">Configuración</h1>
        {/* En móvil ya está la campana de MobileHeader; esta es solo para desktop. */}
        <div className="hidden md:block">
          <NotificationBell align="right" />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

      {/* Perfil */}
      <section className="rounded-xl border border-line-light dark:border-line-dark bg-surface-elevated-light dark:bg-surface-elevated-dark p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-medium text-ink-light dark:text-ink-dark">Perfil</h2>
          <div className="flex items-center gap-2">
            {user?.is_admin && (
              <span className="flex items-center gap-1 text-xs font-medium px-2 py-1 rounded-full bg-accent/10 text-accent">
                <ShieldCheck size={13} />
                Administrador
              </span>
            )}
            {user?.created_at && (
              <span className="text-xs text-ink-muted-light dark:text-ink-muted-dark">
                Miembro desde {new Date(user.created_at).toLocaleDateString("es-MX", { day: "numeric", month: "short", year: "numeric" })}
              </span>
            )}
          </div>
        </div>
        <form onSubmit={handleProfileSubmit} className="flex flex-col gap-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1 text-ink-light dark:text-ink-dark">Nombre</label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                className="w-full px-3 py-2 rounded-lg border border-line-light dark:border-line-dark bg-transparent focus:outline-none focus:ring-2 focus:ring-accent"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1 text-ink-light dark:text-ink-dark">Correo</label>
              <input
                type="email"
                value={mail}
                onChange={(e) => setMail(e.target.value)}
                required
                aria-describedby={user?.email_verified && mail !== user.mail ? "profile-email-recovery" : undefined}
                className="w-full px-3 py-2 rounded-lg border border-line-light dark:border-line-dark bg-transparent focus:outline-none focus:ring-2 focus:ring-accent"
              />
              {user?.email_verified && mail !== user.mail && (
                <p id="profile-email-recovery" className="mt-1 text-xs text-ink-muted-light dark:text-ink-muted-dark">
                  Cambiar el correo deshabilita la recuperación por enlace.
                </p>
              )}
            </div>
          </div>

          {profileError && <p className="text-sm text-negative">{profileError}</p>}

          <button
            type="submit"
            disabled={isSavingProfile}
            className="self-start px-4 py-2 rounded-lg bg-accent text-white font-medium hover:opacity-90 disabled:opacity-50"
          >
            {isSavingProfile ? "Guardando..." : "Guardar cambios"}
          </button>
        </form>
      </section>

      {/* Contraseña */}
      <section className="rounded-xl border border-line-light dark:border-line-dark bg-surface-elevated-light dark:bg-surface-elevated-dark p-5">
        <h2 className="text-lg font-medium text-ink-light dark:text-ink-dark mb-4">Cambiar contraseña</h2>
        <form onSubmit={handlePasswordSubmit} className="flex flex-col gap-4">
          <div>
            <label className="block text-sm font-medium mb-1 text-ink-light dark:text-ink-dark">Contraseña actual</label>
            <input
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              required
              className="w-full px-3 py-2 rounded-lg border border-line-light dark:border-line-dark bg-transparent focus:outline-none focus:ring-2 focus:ring-accent"
            />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1 text-ink-light dark:text-ink-dark">Nueva contraseña</label>
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                minLength={MIN_PASSWORD_LENGTH}
                required
                className="w-full px-3 py-2 rounded-lg border border-line-light dark:border-line-dark bg-transparent focus:outline-none focus:ring-2 focus:ring-accent"
              />
              {newPassword ? (
                <ul className="mt-2 flex flex-col gap-1">
                  {getPasswordChecks(newPassword).map((check) => (
                    <li
                      key={check.label}
                      className={`flex items-center gap-1.5 text-xs ${
                        check.met ? "text-positive" : "text-ink-muted-light dark:text-ink-muted-dark"
                      }`}
                    >
                      {check.met ? <Check size={13} /> : <X size={13} />}
                      {check.label}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1 text-xs text-ink-muted-light dark:text-ink-muted-dark">{PASSWORD_REQUIREMENTS}</p>
              )}
            </div>
            <div>
              <label className="block text-sm font-medium mb-1 text-ink-light dark:text-ink-dark">Confirmar contraseña</label>
              <input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                className="w-full px-3 py-2 rounded-lg border border-line-light dark:border-line-dark bg-transparent focus:outline-none focus:ring-2 focus:ring-accent"
              />
            </div>
          </div>

          {passwordError && <p className="text-sm text-negative">{passwordError}</p>}

          {/* El backend revoca todas las sesiones al cambiar la contraseña; se
              avisa antes de enviar para que el logout no sorprenda. */}
          <p className="text-xs text-ink-muted-light dark:text-ink-muted-dark">
            Al cambiar la contraseña se cerrará la sesión en todos tus dispositivos, incluido este.
          </p>

          <button
            type="submit"
            disabled={isSavingPassword}
            className="self-start px-4 py-2 rounded-lg bg-accent text-white font-medium hover:opacity-90 disabled:opacity-50"
          >
            {isSavingPassword ? "Guardando..." : "Actualizar contraseña"}
          </button>
        </form>
      </section>

      {/* Preferencias */}
      <section className="rounded-xl border border-line-light dark:border-line-dark bg-surface-elevated-light dark:bg-surface-elevated-dark p-5">
        <h2 className="text-lg font-medium text-ink-light dark:text-ink-dark mb-4">Preferencias</h2>
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-medium text-ink-light dark:text-ink-dark">Tema</p>
            <p className="text-xs text-ink-muted-light dark:text-ink-muted-dark">
              También puedes cambiarlo desde el menú lateral.
            </p>
          </div>
          <button
            type="button"
            onClick={toggleTheme}
            className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium ${
              theme === "dark" ? "bg-amber-500/15 text-amber-500" : "bg-violet-500/15 text-violet-500"
            }`}
          >
            {theme === "dark" ? <Sun size={15} /> : <Moon size={15} />}
            {theme === "dark" ? "Modo claro" : "Modo oscuro"}
          </button>
        </div>
      </section>

      {/* Zona de peligro */}
      <section className="rounded-xl border border-negative/30 bg-surface-elevated-light dark:bg-surface-elevated-dark p-5">
        <h2 className="text-lg font-medium text-negative mb-4">Zona de peligro</h2>

        <div className="flex flex-col gap-3 pb-4 mb-4 border-b border-line-light dark:border-line-dark">
          <p className="text-sm text-ink-muted-light dark:text-ink-muted-dark">
            Cierra la sesión en cualquier otro dispositivo o navegador donde hayas iniciado sesión, incluida esta.
          </p>
          <button
            onClick={handleLogoutAllDevices}
            disabled={isLoggingOutAll}
            className="self-start px-4 py-2 rounded-lg border border-negative text-negative font-medium hover:bg-negative/10 disabled:opacity-50"
          >
            {isLoggingOutAll ? "Cerrando sesiones..." : "Cerrar sesión en todos los dispositivos"}
          </button>
        </div>

        <div className="flex flex-col gap-3">
          <p className="text-sm text-ink-muted-light dark:text-ink-muted-dark">
            Desactivar tu cuenta cerrará tu sesión y ocultará tu acceso. Tus datos no se eliminan de inmediato.
            Se te pedirá tu contraseña para confirmarlo.
          </p>
          {showDeactivateForm ? (
            <form onSubmit={handleDeactivate} className="flex flex-col gap-3">
              <div>
                <label className="block text-sm font-medium mb-1 text-ink-light dark:text-ink-dark">
                  Confirma tu contraseña
                </label>
                <input
                  type="password"
                  value={deactivatePassword}
                  onChange={(e) => setDeactivatePassword(e.target.value)}
                  required
                  autoFocus
                  autoComplete="current-password"
                  className="w-full px-3 py-2 rounded-lg border border-line-light dark:border-line-dark bg-transparent focus:outline-none focus:ring-2 focus:ring-accent"
                />
              </div>

              {deactivateError && <p className="text-sm text-negative">{deactivateError}</p>}

              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setShowDeactivateForm(false);
                    setDeactivatePassword("");
                    setDeactivateError(null);
                  }}
                  className="px-4 py-2 rounded-lg border border-line-light dark:border-line-dark text-ink-light dark:text-ink-dark"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isDeactivating}
                  className="px-4 py-2 rounded-lg border border-negative text-negative font-medium hover:bg-negative/10 disabled:opacity-50"
                >
                  {isDeactivating ? "Desactivando..." : "Desactivar cuenta"}
                </button>
              </div>
            </form>
          ) : (
            <button
              onClick={() => setShowDeactivateForm(true)}
              className="self-start px-4 py-2 rounded-lg border border-negative text-negative font-medium hover:bg-negative/10"
            >
              Desactivar cuenta
            </button>
          )}
        </div>
      </section>

      </div>
    </div>
  );
}
