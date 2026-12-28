import { Pager } from "../ui/Pager";
import { usePages } from "../../hooks/usePages";
import type { upcomingPayments } from "../../store/monthSelectors";
import { formatCurrency, formatDateOnly } from "../../utils/date";

const PAGE_SIZE = 5;

export function UpcomingPayments({ payments }: { payments: ReturnType<typeof upcomingPayments> }) {
  const { visible, page, totalPages, setPage } = usePages(payments, PAGE_SIZE);

  return (
    <>
      <ul className="mt-3 divide-y divide-line">
        {visible.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center justify-between gap-x-3 py-2">
            <div className="min-w-0">
              <p className="font-semibold">{p.name}</p>
              <p className="text-sm text-muted">{formatDateOnly(p.date, { day: "numeric", month: "long" })}</p>
            </div>
            <p className="ml-auto font-bold tabular-nums">{formatCurrency(p.amount)}</p>
          </li>
        ))}
      </ul>
      <Pager label="Páginas de lo que falta" page={page} totalPages={totalPages} onChange={setPage} />
    </>
  );
}
