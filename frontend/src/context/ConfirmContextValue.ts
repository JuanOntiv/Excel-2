import { createContext, useContext } from "react";
import type { ConfirmContextType } from "./ConfirmContext";

export const ConfirmContext = createContext<ConfirmContextType | undefined>(undefined);

export function useConfirm(): ConfirmContextType {
  const context = useContext(ConfirmContext);
  if (!context) throw new Error("useConfirm debe usarse dentro de ConfirmProvider");
  return context;
}
