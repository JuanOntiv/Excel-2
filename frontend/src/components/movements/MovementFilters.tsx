import { useState } from "react";
import { SlidersHorizontal, X } from "lucide-react";
import { useIsMobile } from "../../hooks/useIsMobile";
import type { Category } from "../../types";
import { sanitizeAmountInput } from "../../utils/numberInput";
import { activeFilterCount, EMPTY_FILTERS } from "../transactions/transactionFilters";
import type { TxFilters } from "../transactions/transactionFilters";
import { Button } from "../ui/Button";
import { Dialog } from "../ui/Dialog";
import { Field } from "../ui/Field";
import { fieldClass } from "../ui/fieldClass";

interface MovementFiltersProps {
  filters: TxFilters;
  onChange: (f: TxFilters) => void;
  categories: Category[];
  resultCount: number;
  totalCount: number;
}

export function MovementFilters({ filters, onChange, categories, resultCount, totalCount }: MovementFiltersProps) {
  const isMobile = useIsMobile();
  const [open, setOpen] = useState(false);
  const count = activeFilterCount(filters);
  // Montos y fechas: los que en escritorio quedan tras «Más filtros».
  const extraCount = activeFilterCount({ ...filters, name: "", categoryId: "" });
  const set = (patch: Partial<TxFilters>) => onChange({ ...filters, ...patch });

  const main = (
    <>
      <div className="col-span-2 md:col-span-1">
        <Field label="Buscar">
          {(props) => (
            <input {...props} type="search" value={filters.name} onChange={(e) => set({ name: e.target.value })} placeholder="Concepto..." className={fieldClass} />
          )}
        </Field>
      </div>
      <div className="col-span-2 md:col-span-1">
        <Field label="Categoría">
          {(props) => (
            <select {...props} value={filters.categoryId} onChange={(e) => set({ categoryId: e.target.value })} className={fieldClass}>
              <option value="">Todas</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          )}
        </Field>
      </div>
    </>
  );
  const extra = (
    <>
      <Field label="Monto mínimo">
        {(props) => (
          <input {...props} type="number" min="0" inputMode="decimal" value={filters.minAmount} onChange={(e) => set({ minAmount: sanitizeAmountInput(e.target.value) })} className={fieldClass} />
        )}
      </Field>
      <Field label="Monto máximo">
        {(props) => (
          <input {...props} type="number" min="0" inputMode="decimal" value={filters.maxAmount} onChange={(e) => set({ maxAmount: sanitizeAmountInput(e.target.value) })} className={fieldClass} />
        )}
      </Field>
      <Field label="Desde">
        {(props) => <input {...props} type="date" value={filters.dateFrom} onChange={(e) => set({ dateFrom: e.target.value })} className={fieldClass} />}
      </Field>
      <Field label="Hasta">
        {(props) => <input {...props} type="date" value={filters.dateTo} onChange={(e) => set({ dateTo: e.target.value })} className={fieldClass} />}
      </Field>
    </>
  );

  const clear = count > 0 && (
    <Button variant="ghost" icon={<X size={18} />} onClick={() => onChange(EMPTY_FILTERS)}>
      Limpiar filtros
    </Button>
  );
  const shown = count > 0 && (
    <p role="status" className="text-sm text-muted">Mostrando {resultCount} de {totalCount}</p>
  );

  if (!isMobile) {
    return (
      <div className="flex flex-col gap-3">
        <div className="grid grid-cols-[2fr_1fr_auto] items-end gap-3">
          {main}
          <Button variant="secondary" icon={<SlidersHorizontal size={18} />} aria-expanded={open} onClick={() => setOpen(!open)}>
            {extraCount > 0 ? `Más filtros (${extraCount})` : "Más filtros"}
          </Button>
        </div>
        {open && <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{extra}</div>}
        {count > 0 && <div className="flex flex-wrap items-center justify-between gap-3">{shown}{clear}</div>}
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <Button variant="secondary" icon={<SlidersHorizontal size={18} />} onClick={() => setOpen(true)}>
        {count > 0 ? `Filtros (${count})` : "Filtros"}
      </Button>
      {shown}
      {open && (
        <Dialog title="Filtros" onClose={() => setOpen(false)}>
          <div className="grid grid-cols-2 gap-3">
            {main}
            {extra}
          </div>
          <div className="mt-5 flex flex-col gap-2">
            <Button onClick={() => setOpen(false)}>
              Ver {resultCount} {resultCount === 1 ? "resultado" : "resultados"}
            </Button>
            {clear}
          </div>
        </Dialog>
      )}
    </div>
  );
}
