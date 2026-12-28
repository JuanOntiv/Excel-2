import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { Pager } from "../ui/Pager";
import { usePages } from "../../hooks/usePages";
import { formatCurrency, formatDateOnly } from "../../utils/date";
import type { RecurringTransaction } from "../../types";

const PAGE_SIZE = 5;

interface Props {
  pending: RecurringTransaction[];
  onConfirm: (trx: RecurringTransaction) => void;
  onSkip: (trx: RecurringTransaction) => void;
}

export function PendingConfirmationBanner({ pending, onConfirm, onSkip }: Props) {
  const { visible, page, totalPages, setPage } = usePages(pending, PAGE_SIZE);

  if (pending.length === 0) return null;

  return (
    <Card tone="gold">
      <h2 className="mb-3 text-lg font-bold">Por confirmar</h2>
      <ul className="flex flex-col gap-2">
        {visible.map((trx) => (
          <li key={trx.id} className="flex flex-wrap items-center justify-between gap-3 rounded-control bg-card p-3 text-ink">
            <div className="min-w-0">
              <p className="font-semibold">{trx.name}</p>
              <p className="text-sm text-muted">
                {trx.type === "income" ? "Entra" : "Sale"} {formatCurrency(trx.amount)} · {formatDateOnly(trx.next_execution)}
              </p>
            </div>
            <div className="ml-auto flex gap-2">
              <Button variant="secondary" aria-label={`Omitir ${trx.name}`} onClick={() => onSkip(trx)}>Omitir</Button>
              <Button aria-label={`Confirmar ${trx.name}`} onClick={() => onConfirm(trx)}>Confirmar</Button>
            </div>
          </li>
        ))}
      </ul>
      <Pager label="Páginas por confirmar" page={page} totalPages={totalPages} onChange={setPage} onColor />
    </Card>
  );
}
