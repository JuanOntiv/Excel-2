import { useState } from "react";
import type { FormEvent } from "react";
import { isAxiosError } from "axios";
import { useNavigate } from "react-router-dom";
import { Plus, ShieldCheck } from "lucide-react";
import { useAuth } from "../context/AuthContextValue";
import { useTheme } from "../context/ThemeContextValue";
import { useConfirm } from "../context/ConfirmContextValue";
import { useToast } from "../context/ToastContextValue";
import { updateProfile, deactivateAccount, changePassword, logoutAllDevices } from "../api/users";
import { PasswordChecks } from "../components/common/PasswordChecks";
import { ThemeToggle } from "../components/common/ThemeToggle";
import { NotificationBell } from "../components/notifications/NotificationBell";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { Field } from "../components/ui/Field";
import { fieldClass } from "../components/ui/fieldClass";
import { PageHeader } from "../components/ui/PageHeader";
import { Segmented } from "../components/ui/Segmented";
import { useNewMovement } from "../context/NewMovementContextValue";
import { validatePasswordStrength, PASSWORD_REQUIREMENTS, MIN_PASSWORD_LENGTH } from "../utils/password";
import { isRateLimited, rateLimitMessageFrom } from "../api/notify";

export default function Settings() {
  const { user, refreshUser, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { toast } = useToast();
  const confirm = useConfirm();
  const navigate = useNavigate();
  const { openCreate } = useNewMovement();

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
      confirmLabel: "Cerrar sesión",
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
      confirmLabel: "Desactivar cuenta",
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
    <div className="flex flex-col gap-3 text-ink md:gap-4">
      <PageHeader
        title="Configuración"
        subtitle="Tus datos, tu contraseña y la seguridad de tu cuenta"
        actions={
          <>
            <Button className="max-md:hidden" icon={<Plus size={18} strokeWidth={2.6} />} onClick={() => openCreate()}>
              Nuevo movimiento
            </Button>
            {/* En móvil el tema y la campana ya están en el encabezado. */}
            <div className="hidden items-center gap-2 md:flex">
              <ThemeToggle look="plain" />
              <NotificationBell align="right" />
            </div>
          </>
        }
      />

      <div className="grid grid-cols-1 items-start gap-3 md:gap-4 lg:grid-cols-2">
        <div className="flex flex-col gap-3 md:gap-4">
          <Card>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-bold">Perfil</h2>
              <div className="flex flex-wrap items-center gap-2">
                {user?.is_admin && (
                  <span className="flex items-center gap-1 rounded-chip bg-chip px-2 py-1 text-xs font-semibold">
                    <ShieldCheck size={14} aria-hidden="true" />
                    Administrador
                  </span>
                )}
                {user?.created_at && (
                  <span className="text-xs text-muted">
                    Miembro desde {new Date(user.created_at).toLocaleDateString("es-MX", { day: "numeric", month: "short", year: "numeric" })}
                  </span>
                )}
              </div>
            </div>
            <form onSubmit={handleProfileSubmit} className="flex flex-col gap-4">
              <Field label="Nombre">
                {(props) => <input {...props} value={name} onChange={(e) => setName(e.target.value)} required className={fieldClass} />}
              </Field>
              <Field
                label="Correo"
                hint={user?.email_verified && mail !== user.mail ? "Cambiar el correo deshabilita la recuperación por enlace." : undefined}
              >
                {(props) => <input {...props} type="email" value={mail} onChange={(e) => setMail(e.target.value)} required className={fieldClass} />}
              </Field>

              {profileError && <p role="alert" className="text-sm font-semibold text-danger">{profileError}</p>}

              <Button type="submit" disabled={isSavingProfile} className="self-start">
                {isSavingProfile ? "Guardando..." : "Guardar cambios"}
              </Button>
            </form>
          </Card>

          <Card>
            <h2 className="mb-4 text-lg font-bold">Apariencia</h2>
            <Segmented
              label="Tema"
              value={theme}
              options={[
                { value: "light", label: "Claro" },
                { value: "dark", label: "Oscuro" },
              ]}
              onChange={(value, button) => {
                if (value !== theme) toggleTheme(button);
              }}
            />
            <p className="mt-2 text-xs text-muted">También puedes cambiarlo desde el encabezado o el menú de tu cuenta.</p>
          </Card>
        </div>

        <Card>
          <h2 className="mb-4 text-lg font-bold">Contraseña</h2>
          <form onSubmit={handlePasswordSubmit} className="flex flex-col gap-4">
            <Field label="Contraseña actual">
              {(props) => (
                <input {...props} type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} required className={fieldClass} />
              )}
            </Field>
            <div className="flex flex-col gap-2">
              <Field label="Nueva contraseña" hint={newPassword ? undefined : PASSWORD_REQUIREMENTS}>
                {(props) => (
                  <input
                    {...props}
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    minLength={MIN_PASSWORD_LENGTH}
                    required
                    className={fieldClass}
                  />
                )}
              </Field>
              {newPassword && <PasswordChecks password={newPassword} />}
            </div>
            <Field label="Confirmar contraseña">
              {(props) => (
                <input {...props} type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} required className={fieldClass} />
              )}
            </Field>

            {passwordError && <p role="alert" className="text-sm font-semibold text-danger">{passwordError}</p>}

            {/* El backend revoca todas las sesiones al cambiar la contraseña; se
                avisa antes de enviar para que el logout no sorprenda. */}
            <p className="text-xs text-muted">
              Al cambiar la contraseña se cerrará la sesión en todos tus dispositivos, incluido este.
            </p>

            <Button type="submit" disabled={isSavingPassword} className="self-start">
              {isSavingPassword ? "Guardando..." : "Actualizar contraseña"}
            </Button>
          </form>
        </Card>

        <Card className="lg:col-span-2">
          <h2 className="mb-4 text-lg font-bold">Cuenta y sesiones</h2>

          <div className="grid gap-4 lg:grid-cols-2 lg:gap-10">
            <div className="flex flex-col gap-3 max-lg:border-b max-lg:border-line max-lg:pb-4">
              <p className="text-sm text-muted">
                Cierra la sesión en cualquier otro dispositivo o navegador donde hayas iniciado sesión, incluida esta.
              </p>
              <Button variant="secondary" onClick={handleLogoutAllDevices} disabled={isLoggingOutAll} className="self-start">
                {isLoggingOutAll ? "Cerrando sesiones..." : "Cerrar sesión en todos los dispositivos"}
              </Button>
            </div>

            <div className="flex flex-col gap-3">
              <p className="text-sm text-muted">
                Desactivar tu cuenta cerrará tu sesión y ocultará tu acceso. Tus datos no se eliminan de inmediato.
                Se te pedirá tu contraseña para confirmarlo.
              </p>
              {showDeactivateForm ? (
                <form onSubmit={handleDeactivate} className="flex flex-col gap-3">
                  <Field label="Confirma tu contraseña">
                    {(props) => (
                      <input
                        {...props}
                        type="password"
                        value={deactivatePassword}
                        onChange={(e) => setDeactivatePassword(e.target.value)}
                        required
                        autoFocus
                        autoComplete="current-password"
                        className={fieldClass}
                      />
                    )}
                  </Field>

                  {deactivateError && <p role="alert" className="text-sm font-semibold text-danger">{deactivateError}</p>}

                  <div className="flex flex-wrap gap-3">
                    <Button
                      variant="secondary"
                      onClick={() => {
                        setShowDeactivateForm(false);
                        setDeactivatePassword("");
                        setDeactivateError(null);
                      }}
                    >
                      Cancelar
                    </Button>
                    <Button type="submit" variant="danger" disabled={isDeactivating}>
                      {isDeactivating ? "Desactivando..." : "Desactivar cuenta"}
                    </Button>
                  </div>
                </form>
              ) : (
                <Button variant="secondary" onClick={() => setShowDeactivateForm(true)} className="self-start text-danger!">
                  Desactivar cuenta
                </Button>
              )}
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
