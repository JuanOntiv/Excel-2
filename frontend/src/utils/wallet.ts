import type { Wallet } from "../types";

// Texto con el que el servidor crea la cartera General; en pantalla decimos «cartera».
const DEFAULT_DESCRIPTION = "Wallet principal con todos tus movimientos";

export function walletDescription(wallet: Pick<Wallet, "description">): string | null {
  return wallet.description === DEFAULT_DESCRIPTION ? "Cartera principal con todos tus movimientos" : wallet.description;
}
