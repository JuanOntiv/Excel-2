import { useMemo } from "react";
import { byPeriod, byType, byWallet } from "../store/selectors";
import { useTransactionsStore } from "../store/transactionsStore";
import { getPeriodRange, getPreviousPeriodRange } from "../utils/date";
import type { Period } from "../utils/date";
import type { Transaction, TransactionType } from "../types";

/**
 * Movimientos de un tipo y cartera: los del periodo, los del periodo anterior
 * (null en "all", que no tiene) y todo el historial. Lee la caché en memoria.
 */
export function useMovements(type: TransactionType | "all", period: Period, walletId: string | null) {
  const items = useTransactionsStore((s) => s.items);
  const storeStatus = useTransactionsStore((s) => s.status);
  const error = useTransactionsStore((s) => s.error);

  const all = useMemo(
    () => byWallet(type === "all" ? items : byType(items, type), walletId),
    [items, type, walletId]
  );
  const inPeriod = useMemo(() => byPeriod(all, getPeriodRange(period)), [all, period]);
  const previous: Transaction[] | null = useMemo(() => {
    const range = getPreviousPeriodRange(period);
    return range ? byPeriod(all, range) : null;
  }, [all, period]);

  // "partial" también es carga: con lotes pendientes los totales saldrían incompletos.
  const status: "loading" | "ready" | "error" =
    storeStatus === "ready" ? "ready" : storeStatus === "error" ? "error" : "loading";

  return { status, error, inPeriod, previous, all };
}
