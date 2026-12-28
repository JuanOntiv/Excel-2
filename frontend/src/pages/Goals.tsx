import { useState } from "react";
import { ChevronDown, Plus, Target } from "lucide-react";
import { GoalFormModal } from "../components/goals/GoalFormModal";
import { GoalItem } from "../components/goals/GoalItem";
import { ThemeToggle } from "../components/common/ThemeToggle";
import { NotificationBell } from "../components/notifications/NotificationBell";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { EmptyState } from "../components/ui/EmptyState";
import { ErrorState } from "../components/ui/ErrorState";
import { PageHeader } from "../components/ui/PageHeader";
import { Skeleton } from "../components/ui/Skeleton";
import { useConfirm } from "../context/ConfirmContextValue";
import { useNewMovement } from "../context/NewMovementContextValue";
import { useToast } from "../context/ToastContextValue";
import { useCategories } from "../hooks/useCategories";
import { useWallets } from "../hooks/useWallets";
import { useGoalsStore } from "../store/goalsStore";
import { nearestGoal } from "../store/monthSelectors";
import type { GoalPayload } from "../api/goals";
import type { GoalProgress } from "../types";

export default function Goals() {
  const { toast } = useToast();
  const confirm = useConfirm();
  const { openCreate } = useNewMovement();
  // El progreso lo calcula el servidor y viene con la lista (ver store/goalsStore).
  const goals = useGoalsStore((s) => s.items);
  const status = useGoalsStore((s) => s.status);
  const error = useGoalsStore((s) => s.error);
  const { wallets } = useWallets();
  const { categories } = useCategories(true);
  // null: cerrado. { goal: null }: nueva.
  const [form, setForm] = useState<{ goal: GoalProgress | null } | null>(null);
  const [showPrevious, setShowPrevious] = useState(false);

  const active = goals.filter((g) => g.status === "active").sort((a, b) => a.end_date.localeCompare(b.end_date));
  const previous = goals.filter((g) => g.status !== "active").sort((a, b) => b.end_date.localeCompare(a.end_date));
  const nearestId = nearestGoal(goals)?.id;

  async function handleSubmit(payload: GoalPayload) {
    const store = useGoalsStore.getState();
    const editing = form?.goal;
    if (editing) {
      await store.update(editing.id, payload);
    } else {
      await store.create(payload);
    }
    toast.success(editing ? "Meta actualizada." : "Meta creada.");
  }

  async function handleDelete(g: GoalProgress) {
    if (!(await confirm({ message: `¿Eliminar "${g.name}"?`, confirmLabel: "Eliminar", tone: "danger" }))) return;
    try {
      await useGoalsStore.getState().remove(g.id);
      toast.success("Meta eliminada.");
    } catch {
      toast.error("No se pudo eliminar la meta.");
    }
  }

  async function handleClose(g: GoalProgress) {
    if (!(await confirm({ message: `¿Cerrar la meta "${g.name}" con su avance actual?`, confirmLabel: "Cerrar meta" }))) return;
    try {
      await useGoalsStore.getState().close(g.id);
      toast.success("Meta cerrada.");
    } catch {
      await useGoalsStore.getState().revalidate();
      toast.error("No se pudo cerrar la meta. Comprueba su avance e inténtalo de nuevo.");
    }
  }

  async function handleCancel(g: GoalProgress) {
    const ok = await confirm({ message: `¿Cancelar la meta "${g.name}"?`, confirmLabel: "Cancelar meta", cancelLabel: "Volver" });
    if (!ok) return;
    try {
      await useGoalsStore.getState().cancel(g.id);
      toast.success("Meta cancelada.");
    } catch {
      toast.error("No se pudo cancelar la meta.");
    }
  }

  function item(g: GoalProgress) {
    const wallet = wallets.find((w) => w.id === g.wallet_id)?.name;
    const category = categories.find((c) => c.id === g.category_id)?.name;
    return (
      <GoalItem
        key={g.id}
        goal={g}
        scope={[wallet && `Cartera: ${wallet}`, category && `Categoría: ${category}`].filter(Boolean).join(" · ")}
        featured={g.id === nearestId}
        onEdit={() => setForm({ goal: g })}
        onDelete={() => handleDelete(g)}
        onCancel={() => handleCancel(g)}
        onClose={() => handleClose(g)}
      />
    );
  }

  const grid = "grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-4 xl:grid-cols-3";

  return (
    <div className="flex flex-col gap-3 text-ink md:gap-4">
      <PageHeader
        title="Metas"
        subtitle="Ponte un objetivo de ahorro o un límite de gasto y sigue tu avance"
        actions={
          <>
            <Button variant="surface" icon={<Target size={18} />} onClick={() => setForm({ goal: null })}>
              Nueva meta
            </Button>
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

      {status === "error" ? (
        <Card>
          <ErrorState message={error ?? "No se pudieron cargar las metas."} onRetry={() => useGoalsStore.getState().refresh()} />
        </Card>
      ) : status !== "ready" ? (
        <Skeleton label="Cargando metas" className="h-64 rounded-card" />
      ) : (
        <>
          {active.length > 0 ? (
            <div className={grid}>{active.map(item)}</div>
          ) : (
            <Card>
              <EmptyState
                title="Ponle nombre a tu ahorro"
                text="Junta un monto o ponle un tope a tus gastos, y ve cuánto te falta."
                action={<Button onClick={() => setForm({ goal: null })}>Crear una meta</Button>}
              />
            </Card>
          )}

          {previous.length > 0 && (
            <>
              <Button
                variant="ghost"
                className="self-start"
                aria-expanded={showPrevious}
                onClick={() => setShowPrevious((open) => !open)}
              >
                Metas anteriores ({previous.length})
                <ChevronDown size={18} aria-hidden="true" className={showPrevious ? "rotate-180" : ""} />
              </Button>
              {showPrevious && <div className={grid}>{previous.map(item)}</div>}
            </>
          )}
        </>
      )}

      {form && <GoalFormModal goal={form.goal} onClose={() => setForm(null)} onSubmit={handleSubmit} />}
    </div>
  );
}
