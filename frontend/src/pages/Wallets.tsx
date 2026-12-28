import { useState } from "react";
import { Pencil, Plus, Trash2, Wallet as WalletIcon } from "lucide-react";
import { Link } from "react-router-dom";
import { BigFigure } from "../components/home/BigFigure";
import { money } from "../components/movements/summary";
import { ThemeToggle } from "../components/common/ThemeToggle";
import { NotificationBell } from "../components/notifications/NotificationBell";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { EmptyState } from "../components/ui/EmptyState";
import { ErrorState } from "../components/ui/ErrorState";
import { PageHeader } from "../components/ui/PageHeader";
import { Skeleton } from "../components/ui/Skeleton";
import { WalletFormModal } from "../components/wallets/WalletFormModal";
import { useConfirm } from "../context/ConfirmContextValue";
import { useNewMovement } from "../context/NewMovementContextValue";
import { useToast } from "../context/ToastContextValue";
import { useWallets } from "../hooks/useWallets";
import { monthRange, upToDay } from "../store/monthSelectors";
import { byPeriod, byWallet, summarize } from "../store/selectors";
import { useTransactionsStore } from "../store/transactionsStore";
import { useWalletsStore } from "../store/walletsStore";
import { todayKey } from "../utils/date";
import { walletDescription } from "../utils/wallet";
import type { Transaction, Wallet } from "../types";

interface WalletCardProps {
  wallet: Wallet;
  /** null mientras no estén todos los movimientos. */
  transactions: Transaction[] | null;
  isLoading: boolean;
  onEdit: () => void;
  onDelete: () => void;
}

function WalletCard({ wallet, transactions, isLoading, onEdit, onDelete }: WalletCardProps) {
  const general = wallet.is_default;
  // General incluye todo: sus movimientos no la traen en wallet_ids.
  const rows = transactions && (general ? transactions : byWallet(transactions, wallet.id));
  const balance = rows && summarize(upToDay(rows, todayKey())).balance;
  const month = rows && summarize(byPeriod(rows, monthRange(todayKey())));
  const description = walletDescription(wallet);
  const quiet = general ? "text-white/75" : "text-muted";
  const action = `inline-flex min-h-11 min-w-11 items-center justify-center rounded-control ${
    general ? "text-white/75 hover:bg-white/10 hover:text-white" : "text-muted hover:bg-chip"
  }`;

  return (
    <Card as="article" tone={general ? "hero" : "plain"} className={`relative ${general ? "col-span-full dark:bg-wine" : ""}`}>
      <Link
        to={`/wallets/${wallet.id}`}
        className={`flex flex-col gap-3 rounded-control ${general ? "lg:flex-row lg:items-end lg:justify-between lg:gap-8" : ""}`}
      >
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          {/* El margen deja sitio a los botones de la esquina. */}
          <div>
            <h2 className={`font-bold ${general ? "pr-12 text-2xl" : "pr-24 text-lg"}`}>{wallet.name}</h2>
            {description && <p className={`text-sm ${quiet}`}>{description}</p>}
          </div>
          {balance === null
            ? isLoading && <Skeleton label="Cargando saldo" className="h-20" />
            : <BigFigure text={money(balance)} max={general ? "3.5rem" : "2.125rem"} />}
        </div>
        {month && rows && (
          <dl className={`grid grid-cols-2 gap-x-4 gap-y-2 text-sm ${general ? "md:flex md:gap-x-10" : ""}`}>
            <div>
              <dt className={quiet}>Entró este mes</dt>
              <dd className={`font-semibold ${general ? "md:text-xl" : "dark:text-income"}`}>{money(month.total_income)}</dd>
            </div>
            <div>
              <dt className={quiet}>Salió este mes</dt>
              <dd className={`font-semibold ${general ? "md:text-xl" : "dark:text-gold"}`}>{money(month.total_expenses)}</dd>
            </div>
            <div className={general ? "" : "col-span-2"}>
              <dt className={general ? `${quiet} max-md:sr-only` : "sr-only"}>Movimientos</dt>
              <dd className={general ? "max-md:text-white/75 md:text-xl md:font-semibold" : quiet}>
                {rows.length}
                <span className={general ? "md:sr-only" : ""}> {rows.length === 1 ? "movimiento" : "movimientos"}</span>
              </dd>
            </div>
          </dl>
        )}
      </Link>
      <div className="absolute top-3 right-3 flex md:top-4 md:right-4">
        <button type="button" aria-label={`Editar ${wallet.name}`} title="Editar" onClick={onEdit} className={action}>
          <Pencil size={18} aria-hidden="true" />
        </button>
        {!general && (
          <button type="button" aria-label={`Eliminar ${wallet.name}`} title="Eliminar" onClick={onDelete} className={action}>
            <Trash2 size={18} aria-hidden="true" />
          </button>
        )}
      </div>
    </Card>
  );
}

export default function Wallets() {
  const { toast } = useToast();
  const confirm = useConfirm();
  const { openCreate } = useNewMovement();
  const { wallets, isLoading, error } = useWallets();
  const items = useTransactionsStore((s) => s.items);
  const txStatus = useTransactionsStore((s) => s.status);
  const txError = useTransactionsStore((s) => s.error);
  // null: cerrado. { wallet: null }: nueva.
  const [form, setForm] = useState<{ wallet: Wallet | null } | null>(null);

  const sorted = [...wallets].sort((a, b) => Number(b.is_default) - Number(a.is_default));

  async function handleSubmit(payload: { name: string; description?: string }) {
    const store = useWalletsStore.getState();
    const editing = form?.wallet;
    if (editing) {
      await store.update(editing.id, payload);
    } else {
      await store.create(payload);
    }
    toast.success(editing ? "Cartera actualizada." : "Cartera creada.");
  }

  async function handleDelete(w: Wallet) {
    const ok = await confirm({ message: `¿Eliminar "${w.name}"?`, confirmLabel: "Eliminar", tone: "danger" });
    if (!ok) return;
    try {
      await useWalletsStore.getState().remove(w.id);
      toast.success("Cartera eliminada.");
    } catch {
      toast.error("No se pudo eliminar la cartera.");
    }
  }

  return (
    <div className="flex flex-col gap-3 text-ink md:gap-4">
      <PageHeader
        title="Carteras"
        subtitle="Un movimiento puede estar en varias carteras, así que sus saldos no se suman"
        actions={
          <>
            <Button variant="surface" icon={<WalletIcon size={18} />} onClick={() => setForm({ wallet: null })}>
              Nueva cartera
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

      {txStatus === "error" && (
        <Card>
          <ErrorState
            message={txError ?? "No se pudieron cargar tus movimientos."}
            onRetry={() => useTransactionsStore.getState().refresh()}
          />
        </Card>
      )}

      {error ? (
        <Card>
          <ErrorState message={error} onRetry={() => useWalletsStore.getState().refresh()} />
        </Card>
      ) : isLoading ? (
        <Skeleton label="Cargando carteras" className="h-52 rounded-card" />
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-4 xl:grid-cols-3">
          {sorted.map((w) => (
            <WalletCard
              key={w.id}
              wallet={w}
              transactions={txStatus === "ready" ? items : null}
              isLoading={txStatus !== "error"}
              onEdit={() => setForm({ wallet: w })}
              onDelete={() => handleDelete(w)}
            />
          ))}
          {sorted.length === 1 && sorted[0].is_default && (
            <Card className="col-span-full">
              <EmptyState title="Aún no tienes otras carteras" text="Sirven para agrupar movimientos, como un viaje o la casa." />
            </Card>
          )}
        </div>
      )}

      {form && <WalletFormModal wallet={form.wallet} onClose={() => setForm(null)} onSubmit={handleSubmit} />}
    </div>
  );
}
