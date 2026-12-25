import { useMemo, useState } from "react";
import type { ComponentProps, ReactNode } from "react";
import { TransactionFormModal } from "../components/transactions/TransactionFormModal";
import { useCategories } from "../hooks/useCategories";
import { useWallets } from "../hooks/useWallets";
import { useTransactionsStore } from "../store/transactionsStore";
import type { Transaction, TransactionType } from "../types";
import { NewMovementContext } from "./NewMovementContextValue";
import type { NewMovementContextType } from "./NewMovementContextValue";
import { useToast } from "./ToastContextValue";

interface Request {
  type: TransactionType;
  walletId: string | null;
  transaction: Transaction | null;
}

type Payload = Parameters<ComponentProps<typeof TransactionFormModal>["onSubmit"]>[0];

export function NewMovementProvider({ children }: { children: ReactNode }) {
  const { toast } = useToast();
  // Con ocultas: al editar hay que poder mostrar la categoría que ya tenía.
  const { categories } = useCategories(true);
  const { wallets } = useWallets();
  const [request, setRequest] = useState<Request | null>(null);

  const actions = useMemo<NewMovementContextType>(
    () => ({
      openCreate: (o) => setRequest({ type: o?.type ?? "expense", walletId: o?.walletId ?? null, transaction: null }),
      openEdit: (t) => setRequest({ type: t.type, walletId: null, transaction: t }),
    }),
    []
  );

  async function handleSubmit(payload: Payload) {
    const store = useTransactionsStore.getState();
    const editing = request?.transaction;
    if (editing) {
      // El tipo de un movimiento no se cambia: no va en el PATCH.
      const changes: Partial<Payload> = { ...payload };
      delete changes.type;
      await store.update(editing.id, changes);
    } else {
      await store.create(payload);
    }
    toast.success(editing ? "Movimiento actualizado" : "Movimiento guardado");
  }

  return (
    <NewMovementContext.Provider value={actions}>
      {children}
      {request && (
        <TransactionFormModal
          initialType={request.type}
          categories={categories}
          wallets={wallets}
          defaultWalletId={request.walletId}
          transaction={request.transaction}
          onClose={() => setRequest(null)}
          onSubmit={handleSubmit}
        />
      )}
    </NewMovementContext.Provider>
  );
}
