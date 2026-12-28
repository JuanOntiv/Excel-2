import { useState } from "react";
import { ArrowLeft, Pencil, Plus } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { exportTransactions } from "../api/transactions";
import { CategoryBars } from "../components/charts/CategoryBars";
import { TimeBarChart } from "../components/charts/TimeBarChart";
import { ExportMenu } from "../components/common/ExportMenu";
import { MovementFilters } from "../components/movements/MovementFilters";
import { MovementList } from "../components/movements/MovementList";
import { ThemeToggle } from "../components/common/ThemeToggle";
import { NotificationBell } from "../components/notifications/NotificationBell";
import { applyFilters, EMPTY_FILTERS } from "../components/transactions/transactionFilters";
import type { TxFilters } from "../components/transactions/transactionFilters";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { EmptyState } from "../components/ui/EmptyState";
import { ErrorState } from "../components/ui/ErrorState";
import { Field } from "../components/ui/Field";
import { fieldClass } from "../components/ui/fieldClass";
import { PageHeader } from "../components/ui/PageHeader";
import { Skeleton } from "../components/ui/Skeleton";
import { WalletFormModal } from "../components/wallets/WalletFormModal";
import { WalletRulesPanel } from "../components/wallets/WalletRulesPanel";
import { WalletSummary } from "../components/wallets/WalletSummary";
import { useNewMovement } from "../context/NewMovementContextValue";
import { useToast } from "../context/ToastContextValue";
import { useCategories } from "../hooks/useCategories";
import { useMovements } from "../hooks/useMovements";
import { useWallets } from "../hooks/useWallets";
import { useTransactionsStore } from "../store/transactionsStore";
import { useWalletsStore } from "../store/walletsStore";
import { getPeriodRange, PERIOD_OPTIONS } from "../utils/date";
import { walletDescription } from "../utils/wallet";
import type { Period } from "../utils/date";
import type { Wallet } from "../types";

const backLink = (
  <Link to="/wallets" className="inline-flex min-h-11 items-center gap-1.5 self-start rounded-control text-sm font-semibold text-muted hover:text-ink">
    <ArrowLeft size={18} aria-hidden="true" />
    Carteras
  </Link>
);

export default function WalletDetail() {
  const { walletId } = useParams<{ walletId: string }>();
  // La cartera sale de la caché en memoria, ya cargada por AppShell.
  const { wallets, isLoading, error } = useWallets();
  const wallet = wallets.find((w) => w.id === walletId);

  // key: al cambiar de cartera se reinician periodo, filtros y reglas.
  if (wallet) return <Detail key={wallet.id} wallet={wallet} />;

  return (
    <div className="flex flex-col gap-3 text-ink md:gap-4">
      {isLoading ? (
        <Skeleton label="Cargando cartera" className="h-52 rounded-card" />
      ) : error ? (
        <Card>
          <ErrorState message={error} onRetry={() => useWalletsStore.getState().refresh()} />
        </Card>
      ) : (
        <>
          {backLink}
          <Card>
            <EmptyState title="No encontramos esta cartera" text="Puede que la hayas eliminado." />
          </Card>
        </>
      )}
    </div>
  );
}

function Detail({ wallet }: { wallet: Wallet }) {
  const { toast } = useToast();
  const { openCreate } = useNewMovement();
  const [editing, setEditing] = useState(false);
  const [period, setPeriod] = useState<Period>("month");
  const [filters, setFilters] = useState<TxFilters>(EMPTY_FILTERS);
  // Con ocultas: un movimiento antiguo debe seguir mostrando su categoría.
  const { categories } = useCategories(true);
  // General incluye todo; las demás se filtran por wallet_ids.
  const scope = wallet.is_default ? null : wallet.id;
  const { status, error, inPeriod, previous, all } = useMovements("all", period, scope);

  const present = new Set(all.map((t) => t.category_id));
  const categoryOptions = categories
    .filter((c) => !c.is_hidden && present.has(c.id))
    .sort((a, b) => a.name.localeCompare(b.name));
  const activeFilters = {
    ...filters,
    categoryId: categoryOptions.some((c) => c.id === filters.categoryId) ? filters.categoryId : "",
  };
  const filtered = applyFilters(all, activeFilters);

  async function handleEdit(payload: { name: string; description?: string }) {
    await useWalletsStore.getState().update(wallet.id, payload);
    toast.success("Cartera actualizada.");
  }

  async function handleExport(format: "csv" | "xlsx") {
    try {
      await exportTransactions({
        format,
        ...getPeriodRange(period),
        category_id: activeFilters.categoryId || undefined,
        wallet_id: scope ?? undefined,
      });
      toast.success("Exportación lista.");
    } catch {
      toast.error("No se pudo exportar. Intenta de nuevo.");
    }
  }

  return (
    <div className="flex flex-col gap-3 text-ink md:gap-4">
      {backLink}
      <PageHeader
        title={wallet.name}
        subtitle={walletDescription(wallet) ?? undefined}
        actions={
          <>
            <ExportMenu onExport={handleExport} />
            <Button variant="surface" icon={<Pencil size={18} />} onClick={() => setEditing(true)}>
              Editar cartera
            </Button>
            <Button className="max-md:hidden" icon={<Plus size={18} strokeWidth={2.6} />} onClick={() => openCreate({ walletId: scope })}>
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

      {/* El periodo solo acota el resumen y las gráficas, no el historial. */}
      <div className="w-full md:w-56">
        <Field label="Periodo">
          {(props) => (
            <select {...props} value={period} onChange={(e) => setPeriod(e.target.value as Period)} className={fieldClass}>
              {PERIOD_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
          )}
        </Field>
      </div>

      {status === "error" ? (
        <Card>
          <ErrorState
            message={error ?? "No se pudieron cargar tus movimientos."}
            onRetry={() => useTransactionsStore.getState().refresh()}
          />
        </Card>
      ) : status === "loading" ? (
        <Skeleton label="Cargando tus movimientos" className="h-72 rounded-card" />
      ) : (
        <>
          <WalletSummary period={period} inPeriod={inPeriod} previous={previous} />
          <TimeBarChart compare title="Entró y salió" transactions={inPeriod} period={period} />
          <div className="grid grid-cols-1 gap-3 md:gap-4 lg:grid-cols-2">
            <CategoryBars title="Salió por categoría" transactions={inPeriod.filter((t) => t.type === "expense")} categories={categories} />
            <CategoryBars title="Entró por categoría" transactions={inPeriod.filter((t) => t.type === "income")} categories={categories} />
          </div>
        </>
      )}

      {/* Fuera del bloque anterior: al recargar tras cambiar una regla no debe desmontarse. */}
      {!wallet.is_default && <WalletRulesPanel wallet={wallet} />}

      {status === "ready" && (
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
          <MovementList key={JSON.stringify(activeFilters)} transactions={filtered} categories={categories} />
        </Card>
      )}

      {editing && <WalletFormModal wallet={wallet} onClose={() => setEditing(false)} onSubmit={handleEdit} />}
    </div>
  );
}
