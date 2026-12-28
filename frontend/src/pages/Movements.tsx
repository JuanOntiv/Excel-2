import { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { exportTransactions } from "../api/transactions";
import { CategoryBars } from "../components/charts/CategoryBars";
import { TimeBarChart } from "../components/charts/TimeBarChart";
import { ExportMenu } from "../components/common/ExportMenu";
import { MovementsTabs } from "../components/layout/MovementsTabs";
import { MovementFilters } from "../components/movements/MovementFilters";
import { MovementList } from "../components/movements/MovementList";
import { MovementsSummary } from "../components/movements/MovementsSummary";
import { ThemeToggle } from "../components/common/ThemeToggle";
import { NotificationBell } from "../components/notifications/NotificationBell";
import { applyFilters, EMPTY_FILTERS } from "../components/transactions/transactionFilters";
import type { TxFilters } from "../components/transactions/transactionFilters";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { ErrorState } from "../components/ui/ErrorState";
import { Field } from "../components/ui/Field";
import { fieldClass } from "../components/ui/fieldClass";
import { PageHeader } from "../components/ui/PageHeader";
import { Segmented } from "../components/ui/Segmented";
import { Skeleton } from "../components/ui/Skeleton";
import { useConfirm } from "../context/ConfirmContextValue";
import { useNewMovement } from "../context/NewMovementContextValue";
import { useToast } from "../context/ToastContextValue";
import { useCategories } from "../hooks/useCategories";
import { useMovements } from "../hooks/useMovements";
import { useSelectedWallet } from "../hooks/useSelectedWallet";
import { useWallets } from "../hooks/useWallets";
import { useTransactionsStore } from "../store/transactionsStore";
import { getPeriodRange, PERIOD_OPTIONS } from "../utils/date";
import type { Period } from "../utils/date";
import type { Transaction, TransactionType } from "../types";

type View = TransactionType | "all";

const VIEWS: { value: View; label: string }[] = [
  { value: "all", label: "Todo" },
  { value: "income", label: "Entró" },
  { value: "expense", label: "Salió" },
];

export default function Movements() {
  const [params, setParams] = useSearchParams();
  const raw = params.get("type");
  const type: View = raw === "income" || raw === "expense" ? raw : "all";
  const { toast } = useToast();
  const confirm = useConfirm();
  const { openCreate, openEdit } = useNewMovement();
  const [period, setPeriod] = useState<Period>("month");
  const [storedWalletId, setWalletId] = useSelectedWallet();
  const [filters, setFilters] = useState<TxFilters>(EMPTY_FILTERS);
  // Con ocultas: un movimiento antiguo debe seguir mostrando su categoría.
  const { categories } = useCategories(true);
  const { wallets } = useWallets();

  // La cartera General no se elige: es «sin filtro». Una recordada solo se
  // descarta con la lista del servidor (siempre trae General), no con una incompleta.
  const assignable = wallets.filter((w) => !w.is_default);
  const isGone =
    storedWalletId !== null && wallets.some((w) => w.is_default) && !assignable.some((w) => w.id === storedWalletId);
  const walletId = isGone ? null : storedWalletId;
  useEffect(() => {
    if (isGone) setWalletId(null);
  }, [isGone, setWalletId]);

  const { status, error, inPeriod, previous, all } = useMovements(type, period, walletId);

  const present = new Set(all.map((t) => t.category_id));
  const categoryOptions = categories
    .filter((c) => !c.is_hidden && present.has(c.id))
    .sort((a, b) => a.name.localeCompare(b.name));
  // Al cambiar de tipo o cartera, una categoría que ya no se ofrece no filtra.
  const activeFilters = {
    ...filters,
    categoryId: categoryOptions.some((c) => c.id === filters.categoryId) ? filters.categoryId : "",
  };
  const filtered = applyFilters(all, activeFilters);

  async function handleDelete(t: Transaction) {
    const ok = await confirm({ message: `¿Eliminar "${t.name}"?`, confirmLabel: "Eliminar", tone: "danger" });
    if (!ok) return;
    try {
      await useTransactionsStore.getState().remove(t.id);
      toast.success("Movimiento eliminado.");
    } catch {
      toast.error("No se pudo eliminar el movimiento.");
    }
  }

  // Mismo alcance que se ve arriba: periodo, tipo, cartera y categoría.
  async function handleExport(format: "csv" | "xlsx") {
    try {
      await exportTransactions({
        format,
        ...(type !== "all" && { type }),
        ...getPeriodRange(period),
        category_id: activeFilters.categoryId || undefined,
        wallet_id: walletId ?? undefined,
      });
      toast.success("Exportación lista.");
    } catch {
      toast.error("No se pudo exportar. Intenta de nuevo.");
    }
  }

  const income = inPeriod.filter((t) => t.type === "income");
  const expenses = inPeriod.filter((t) => t.type === "expense");

  return (
    <div className="flex flex-col gap-3 text-ink md:gap-4">
      <MovementsTabs />
      <PageHeader
        title="Movimientos"
        subtitle="Todo lo que entra y sale de tu dinero"
        actions={
          <>
            <ExportMenu onExport={handleExport} />
            <Button className="max-md:hidden"
              icon={<Plus size={18} strokeWidth={2.6} />}
              onClick={() => openCreate({ type: type === "all" ? undefined : type, walletId })}
            >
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

      <div className="flex flex-wrap items-end justify-between gap-3">
        <Segmented
          surface
          label="Tipo de movimiento"
          value={type}
          options={VIEWS}
          onChange={(v) => setParams(v === "all" ? {} : { type: v }, { replace: true })}
        />
        <div className="grid w-full grid-cols-2 gap-3 md:w-auto md:min-w-80">
          <Field label="Periodo">
            {(props) => (
              <select {...props} value={period} onChange={(e) => setPeriod(e.target.value as Period)} className={fieldClass}>
                {PERIOD_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
            )}
          </Field>
          <Field label="Cartera">
            {(props) => (
              <select {...props} value={walletId ?? ""} onChange={(e) => setWalletId(e.target.value || null)} className={fieldClass}>
                <option value="">General</option>
                {assignable.map((w) => (
                  <option key={w.id} value={w.id}>{w.name}</option>
                ))}
                {walletId && !assignable.some((w) => w.id === walletId) && (
                  <option value={walletId}>Cartera elegida</option>
                )}
              </select>
            )}
          </Field>
        </div>
      </div>

      {status === "error" ? (
        <Card>
          <ErrorState
            message={error ?? "No se pudieron cargar tus movimientos."}
            onRetry={() => useTransactionsStore.getState().refresh()}
          />
        </Card>
      ) : status === "loading" ? (
        <div className="flex flex-col gap-3 md:gap-4">
          <Skeleton label="Cargando tus movimientos" className="h-36 rounded-card" />
          <div aria-hidden="true" className="h-72 animate-pulse rounded-card bg-track" />
        </div>
      ) : (
        <>
          <MovementsSummary type={type} period={period} inPeriod={inPeriod} previous={previous} />

          {type === "all" ? (
            <>
              <TimeBarChart compare title="Entró y salió" transactions={inPeriod} period={period} />
              <div className="grid grid-cols-1 gap-3 md:gap-4 lg:grid-cols-2">
                <CategoryBars title="Salió por categoría" transactions={expenses} categories={categories} />
                <CategoryBars title="Entró por categoría" transactions={income} categories={categories} />
              </div>
            </>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:gap-4 lg:grid-cols-2">
              <TimeBarChart transactions={inPeriod} period={period} />
              <CategoryBars title="Por categoría" transactions={inPeriod} categories={categories} />
            </div>
          )}

          {/* El historial no depende del periodo: siempre trae todo. */}
          <Card className="flex flex-col gap-4">
            <h2 className="text-[1.3125rem] leading-tight font-bold">Todo tu historial</h2>
            <MovementFilters
              filters={activeFilters}
              onChange={setFilters}
              categories={categoryOptions}
              resultCount={filtered.length}
              totalCount={all.length}
            />
            {/* key: con otros filtros se vuelve a la primera página. */}
            <MovementList
              key={JSON.stringify([type, walletId, activeFilters])}
              transactions={filtered}
              categories={categories}
              onEdit={openEdit}
              onDelete={handleDelete}
            />
          </Card>
        </>
      )}
    </div>
  );
}
