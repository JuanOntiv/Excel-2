import { useState } from "react";
import { Plus, Repeat } from "lucide-react";
import { MovementsTabs } from "../components/layout/MovementsTabs";
import { NotificationBell } from "../components/notifications/NotificationBell";
import { PendingConfirmationBanner } from "../components/recurring/PendingConfirmationBanner";
import { RecurringFormModal } from "../components/recurring/RecurringFormModal";
import { RecurringList } from "../components/recurring/RecurringList";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { ErrorState } from "../components/ui/ErrorState";
import { PageHeader } from "../components/ui/PageHeader";
import { Skeleton } from "../components/ui/Skeleton";
import { useConfirm } from "../context/ConfirmContextValue";
import { useNewMovement } from "../context/NewMovementContextValue";
import { useToast } from "../context/ToastContextValue";
import { useCategories } from "../hooks/useCategories";
import { useRecurring } from "../hooks/useRecurring";
import { spendable, upcomingPayments } from "../store/monthSelectors";
import { useRecurringStore } from "../store/recurringStore";
import { useTransactionsStore } from "../store/transactionsStore";
import { formatCurrency, formatDateOnly, todayKey } from "../utils/date";
import type { createRecurring } from "../api/recurring";
import type { RecurringTransaction } from "../types";

export default function Recurring() {
  const { toast } = useToast();
  const confirm = useConfirm();
  const { openCreate } = useNewMovement();
  // Con ocultas: una recurrencia debe seguir mostrando su categoría.
  const { categories } = useCategories(true);
  const { items, pending, error } = useRecurring();
  const status = useRecurringStore((s) => s.status);
  const transactions = useTransactionsStore((s) => s.items);
  const transactionsStatus = useTransactionsStore((s) => s.status);
  // null: cerrado. { recurring: null }: nueva.
  const [form, setForm] = useState<{ recurring: RecurringTransaction | null } | null>(null);

  async function handleSubmit(payload: Parameters<typeof createRecurring>[0]) {
    const store = useRecurringStore.getState();
    const editing = form?.recurring;
    if (editing) {
      await store.update(editing.id, payload);
    } else {
      await store.create(payload);
    }
    toast.success(editing ? "Recurrencia actualizada." : "Recurrencia creada.");
  }

  async function handlePause(t: RecurringTransaction) {
    try {
      await useRecurringStore.getState().pause(t.id);
      toast.success(`"${t.name}" pausada.`);
    } catch {
      toast.error("No se pudo pausar la recurrencia.");
    }
  }

  async function handleResume(t: RecurringTransaction) {
    try {
      await useRecurringStore.getState().resume(t.id);
      toast.success(`"${t.name}" reanudada.`);
    } catch {
      toast.error("No se pudo reanudar la recurrencia.");
    }
  }

  async function handleCancel(t: RecurringTransaction) {
    const ok = await confirm({
      message: `¿Cancelar "${t.name}"? Dejará de registrarse.`,
      confirmLabel: "Cancelar recurrencia",
      cancelLabel: "Volver",
      tone: "danger",
    });
    if (!ok) return;
    try {
      await useRecurringStore.getState().cancel(t.id);
      toast.success(`"${t.name}" cancelada.`);
    } catch {
      toast.error("No se pudo cancelar la recurrencia.");
    }
  }

  async function handleExecuteNow(t: RecurringTransaction) {
    if (!(await confirm({ message: `¿Registrar "${t.name}" ahora?`, confirmLabel: "Registrar ahora" }))) return;
    try {
      // El store invalida movimientos y metas (ver recurringStore.executeNow).
      await useRecurringStore.getState().executeNow(t.id);
      toast.success(`"${t.name}" registrada.`);
    } catch {
      toast.error("No se pudo registrar la recurrencia.");
    }
  }

  async function handlePending(t: RecurringTransaction, skip: boolean) {
    const action = skip ? "Omitir" : "Confirmar";
    const message = `¿${action} "${t.name}" del ${formatDateOnly(t.next_execution)}?`;
    if (!(await confirm({ message, confirmLabel: action }))) return;
    try {
      await useRecurringStore.getState().resolvePending(t.id, t.next_execution, skip);
      toast.success(skip ? "Fecha omitida." : "Movimiento registrado.");
    } catch {
      await useRecurringStore.getState().refresh();
      toast.error("No se pudo procesar la fecha pendiente. Revisa la lista e inténtalo de nuevo.");
    }
  }

  function upcoming() {
    if (status === "error" || transactionsStatus === "error") {
      return (
        <ErrorState
          message="No se pudo calcular lo que falta."
          onRetry={() => {
            if (status === "error") useRecurringStore.getState().refresh();
            if (transactionsStatus === "error") useTransactionsStore.getState().refresh();
          }}
        />
      );
    }
    // Un total a medias se ve igual que uno correcto: se espera a tener todo.
    if (status !== "ready" || transactionsStatus !== "ready") {
      return <Skeleton label="Cargando lo que falta" className="h-32" />;
    }

    const today = todayKey();
    const payments = upcomingPayments(items, transactions, today);
    const total = spendable(transactions, payments, today).upcoming;

    return (
      <>
        <p data-testid="upcoming-total" className="text-3xl font-extrabold tabular-nums">
          {formatCurrency(total)}
        </p>
        {payments.length === 0 ? (
          <p className="text-sm text-muted">No te queda nada por pagar este mes.</p>
        ) : (
          <ul className="mt-3 divide-y divide-line">
            {payments.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-x-3 py-2">
                <div className="min-w-0">
                  <p className="font-semibold">{p.name}</p>
                  <p className="text-sm text-muted">{formatDateOnly(p.date, { day: "numeric", month: "long" })}</p>
                </div>
                <p className="ml-auto font-bold tabular-nums">{formatCurrency(p.amount)}</p>
              </li>
            ))}
          </ul>
        )}
      </>
    );
  }

  return (
    <div className="flex flex-col gap-3 text-ink md:gap-4">
      <MovementsTabs />
      <PageHeader
        title="Recurrentes"
        actions={
          <>
            <Button variant="secondary" icon={<Repeat size={18} />} onClick={() => setForm({ recurring: null })}>
              Nueva recurrencia
            </Button>
            <Button className="max-md:hidden" icon={<Plus size={18} strokeWidth={2.6} />} onClick={() => openCreate()}>
              Nuevo movimiento
            </Button>
            {/* En móvil la campana ya está en el encabezado. */}
            <div className="hidden md:block">
              <NotificationBell align="right" />
            </div>
          </>
        }
      />

      {status === "ready" && (
        <PendingConfirmationBanner pending={pending} onConfirm={(t) => handlePending(t, false)} onSkip={(t) => handlePending(t, true)} />
      )}

      <div className="grid grid-cols-1 items-start gap-3 md:gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <Card>
          <h2 className="mb-2 text-lg font-bold">Lo que falta este mes</h2>
          {upcoming()}
        </Card>

        <Card>
          <h2 className="mb-3 text-lg font-bold">Todas</h2>
          {status === "error" ? (
            <ErrorState message={error ?? "No se pudieron cargar las recurrencias."} onRetry={() => useRecurringStore.getState().refresh()} />
          ) : status !== "ready" ? (
            <Skeleton label="Cargando recurrentes" className="h-48" />
          ) : (
            <RecurringList
              items={items}
              categories={categories}
              onEdit={(t) => setForm({ recurring: t })}
              onPause={handlePause}
              onResume={handleResume}
              onCancel={handleCancel}
              onExecuteNow={handleExecuteNow}
            />
          )}
        </Card>
      </div>

      {form && <RecurringFormModal recurring={form.recurring} onClose={() => setForm(null)} onSubmit={handleSubmit} />}
    </div>
  );
}
