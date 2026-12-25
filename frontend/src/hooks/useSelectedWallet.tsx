import { useState, useCallback } from "react";

const STORAGE_KEY = "transactionsWalletId";

/**
 * Cartera activa en Movimientos.
 *
 * Se guarda en localStorage (mismo patrón que ThemeContext) para que la
 * selección sobreviva al salir de la pantalla y al recargar la página.
 *
 * null = "Todas": no se manda wallet_id y el backend devuelve todo, que es
 * justo el comportamiento de la cartera default (implícita).
 */
export function useSelectedWallet() {
  const [walletId, setWalletIdState] = useState<string | null>(() =>
    localStorage.getItem(STORAGE_KEY)
  );

  const setWalletId = useCallback((id: string | null) => {
    if (id) localStorage.setItem(STORAGE_KEY, id);
    else localStorage.removeItem(STORAGE_KEY);
    setWalletIdState(id);
  }, []);

  return [walletId, setWalletId] as const;
}
