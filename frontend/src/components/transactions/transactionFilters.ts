import type { Transaction } from "../../types";

export interface TxFilters {
  name: string;
  categoryId: string;
  minAmount: string;
  maxAmount: string;
  dateFrom: string;
  dateTo: string;
}

export const EMPTY_FILTERS: TxFilters = {
  name: "",
  categoryId: "",
  minAmount: "",
  maxAmount: "",
  dateFrom: "",
  dateTo: "",
};

export function hasActiveFilters(f: TxFilters): boolean {
  return Boolean(f.name || f.categoryId || f.minAmount || f.maxAmount || f.dateFrom || f.dateTo);
}

// Aplica los filtros (client-side) sobre las transacciones ya cargadas.
export function applyFilters(transactions: Transaction[], f: TxFilters): Transaction[] {
  const name = f.name.trim().toLowerCase();
  const min = parseFloat(f.minAmount);
  const max = parseFloat(f.maxAmount);

  return transactions.filter((t) => {
    if (name && !t.name.toLowerCase().includes(name)) return false;
    if (f.categoryId && t.category_id !== f.categoryId) return false;
    if (!Number.isNaN(min) && t.amount < min) return false;
    if (!Number.isNaN(max) && t.amount > max) return false;
    const d = t.date.slice(0, 10); // YYYY-MM-DD
    if (f.dateFrom && d < f.dateFrom) return false;
    if (f.dateTo && d > f.dateTo) return false;
    return true;
  });
}


export function activeFilterCount(f: TxFilters): number {
  return Object.values(f).filter(Boolean).length;
}
