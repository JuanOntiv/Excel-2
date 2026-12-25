import { createContext, useContext } from "react";
import type { Transaction, TransactionType } from "../types";

export interface NewMovementContextType {
  openCreate: (o?: { type?: TransactionType; walletId?: string | null }) => void;
  openEdit: (t: Transaction) => void;
}

export const NewMovementContext = createContext<NewMovementContextType | undefined>(undefined);

export function useNewMovement() {
  const context = useContext(NewMovementContext);
  if (!context) throw new Error("useNewMovement debe usarse dentro de NewMovementProvider");
  return context;
}
