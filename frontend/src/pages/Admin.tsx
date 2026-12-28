import { useState, useEffect, useCallback } from "react";
import { KeyRound, Plus, UserCheck, UserX } from "lucide-react";
import { listUsers, deactivateUser, reactivateUser } from "../api/admin";
import { AccountRecoveryModal } from "../components/admin/AccountRecoveryModal";
import { ThemeToggle } from "../components/common/ThemeToggle";
import { NotificationBell } from "../components/notifications/NotificationBell";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { EmptyState } from "../components/ui/EmptyState";
import { ErrorState } from "../components/ui/ErrorState";
import { PageHeader } from "../components/ui/PageHeader";
import { Skeleton } from "../components/ui/Skeleton";
import { useAuth } from "../context/AuthContextValue";
import { useConfirm } from "../context/ConfirmContextValue";
import { useNewMovement } from "../context/NewMovementContextValue";
import { useToast } from "../context/ToastContextValue";
import { useIsMobile } from "../hooks/useIsMobile";
import type { User } from "../types";

export default function Admin() {
  const { user: currentUser } = useAuth();
  const { toast } = useToast();
  const confirm = useConfirm();
  const { openCreate } = useNewMovement();
  const isMobile = useIsMobile();
  const [users, setUsers] = useState<User[]>([]);
  const [includeInactive, setIncludeInactive] = useState(true);
  const [isLoading, setIsLoading] = useState(true);
  const [recovering, setRecovering] = useState<User | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);

  const load = useCallback(
    () =>
      listUsers(includeInactive)
        .then(
          (data) => {
            setUsers(data);
            setLoadFailed(false);
          },
          () => setLoadFailed(true),
        )
        .finally(() => setIsLoading(false)),
    [includeInactive],
  );

  useEffect(() => {
    load();
  }, [load]);

  async function handleDeactivate(u: User) {
    if (!(await confirm({ message: `¿Desactivar la cuenta de ${u.name}? No podrá iniciar sesión.`, confirmLabel: "Desactivar", tone: "danger" }))) return;
    setBusyId(u.id);
    try {
      await deactivateUser(u.id);
      setIsLoading(true);
      await load();
      toast.success(`Cuenta de ${u.name} desactivada.`);
    } catch {
      toast.error("No se pudo desactivar el usuario.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleReactivate(u: User) {
    // Reactivar tambien es una accion administrativa sobre la cuenta de otra
    // persona: le devuelve el acceso. Faltaba la confirmacion que si tenia su
    // contraparte (desactivar).
    if (!(await confirm({ message: `¿Reactivar la cuenta de ${u.name}? Volverá a poder iniciar sesión.`, confirmLabel: "Reactivar" }))) return;
    setBusyId(u.id);
    try {
      await reactivateUser(u.id);
      setIsLoading(true);
      await load();
      toast.success(`Cuenta de ${u.name} reactivada.`);
    } catch {
      toast.error("No se pudo reactivar el usuario.");
    } finally {
      setBusyId(null);
    }
  }

  function status(u: User) {
    return (
      <span className={`inline-flex items-center gap-1.5 whitespace-nowrap text-sm font-semibold ${u.is_active ? "text-income" : "text-muted"}`}>
        <span aria-hidden="true" className="h-2 w-2 rounded-full bg-current" />
        {u.is_active ? "Activo" : "Inactivo"}
      </span>
    );
  }

  function badge(u: User) {
    if (!u.is_admin) return null;
    return (
      <span className="ml-2 rounded-chip bg-chip px-2 py-0.5 text-xs font-semibold">
        {u.id === currentUser?.id ? "Tú" : "Admin"}
      </span>
    );
  }

  function mail(u: User) {
    return (
      <>
        {u.mail}
        {/* Explica por qué falta «Recuperar cuenta». */}
        {!u.email_verified && <span className="block text-xs">Correo sin verificar</span>}
      </>
    );
  }

  function actions(u: User) {
    const busy = busyId === u.id;
    return (
      <div className="flex flex-wrap gap-2">
        {/* Sin correo verificado no hay a dónde enviar el enlace; la fila ya lo dice. */}
        {u.email_verified && (
          <Button
            variant="secondary"
            icon={<KeyRound size={18} />}
            aria-label={`Recuperar cuenta de ${u.name}`}
            title="Enviar enlace de recuperación"
            disabled={busy}
            onClick={() => setRecovering(u)}
          >
            Recuperar cuenta
          </Button>
        )}
        {u.is_active ? (
          <Button
            variant="secondary"
            className="text-danger!"
            icon={<UserX size={18} />}
            aria-label={`Desactivar a ${u.name}`}
            disabled={u.is_admin || busy}
            onClick={() => handleDeactivate(u)}
          >
            Desactivar
          </Button>
        ) : (
          <Button
            variant="secondary"
            icon={<UserCheck size={18} />}
            aria-label={`Reactivar a ${u.name}`}
            disabled={busy}
            onClick={() => handleReactivate(u)}
          >
            Reactivar
          </Button>
        )}
      </div>
    );
  }

  function list() {
    if (users.length === 0) {
      return (
        <Card>
          <EmptyState title="No hay usuarios que mostrar" />
        </Card>
      );
    }

    if (isMobile) {
      return (
        <ul className="flex flex-col gap-3">
          {users.map((u) => (
            <li key={u.id}>
              <Card as="div" className="flex flex-col gap-2">
                <p className="font-bold">
                  {u.name}
                  {badge(u)}
                </p>
                <p className="text-sm text-muted">{mail(u)}</p>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {status(u)}
                  {actions(u)}
                </div>
              </Card>
            </li>
          ))}
        </ul>
      );
    }

    return (
      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="whitespace-nowrap border-b border-line text-muted">
                <th className="py-2 pr-4 font-semibold">Nombre</th>
                <th className="py-2 pr-4 font-semibold">Correo</th>
                <th className="py-2 pr-4 font-semibold">Estado</th>
                <th className="py-2 font-semibold">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className="border-b border-line last:border-0">
                  <td className="py-3 pr-4 font-semibold">
                    {u.name}
                    {badge(u)}
                  </td>
                  <td className="py-3 pr-4 text-muted">{mail(u)}</td>
                  <td className="py-3 pr-4">{status(u)}</td>
                  <td className="py-3">{actions(u)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-3 text-ink md:gap-4">
      <PageHeader
        title="Administración"
        subtitle="Envía enlaces de recuperación a los correos verificados o administra el estado de las cuentas."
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

      <label className="flex min-h-11 items-center gap-2 self-start text-sm text-muted">
        <input
          type="checkbox"
          checked={includeInactive}
          onChange={(e) => { setIsLoading(true); setIncludeInactive(e.target.checked); }}
          className="h-5 w-5 accent-ink"
        />
        Mostrar inactivos
      </label>

      {isLoading ? (
        <Skeleton label="Cargando usuarios" className="h-64 rounded-card" />
      ) : loadFailed ? (
        <Card>
          <ErrorState message="No se pudieron cargar los usuarios." onRetry={() => { setIsLoading(true); load(); }} />
        </Card>
      ) : (
        list()
      )}

      {recovering && (
        <AccountRecoveryModal user={recovering} onClose={() => setRecovering(null)} onDone={() => toast.success("El proveedor aceptó el correo de recuperación.")} />
      )}
    </div>
  );
}
