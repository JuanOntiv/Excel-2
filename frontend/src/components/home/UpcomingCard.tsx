import { Link } from "react-router-dom";
import type { UpcomingPayment } from "../../store/monthSelectors";
import { formatCurrencyShort, formatDateOnly } from "../../utils/date";
import { Card } from "../ui/Card";

interface UpcomingCardProps {
  payments: UpcomingPayment[]; // ordenados por fecha
  today: string;
  className?: string;
}

// "Sábado 26, internet"; los de otro mes llevan el mes, y los pasados se marcan.
function label({ date, name }: UpcomingPayment, today: string): string {
  const day =
    date.slice(0, 7) === today.slice(0, 7)
      ? `${formatDateOnly(date, { weekday: "long" })} ${Number(date.slice(8))}`
      : formatDateOnly(date, { day: "numeric", month: "long" });
  const text = date < today ? `Atrasado: ${day}` : day.charAt(0).toUpperCase() + day.slice(1);
  return `${text}, ${name}`;
}

export function UpcomingCard({ payments, today, className = "" }: UpcomingCardProps) {
  return (
    <Card tone="wine" className={`flex flex-col ${className}`}>
      <h2 className="mb-2 text-[1.3125rem] leading-tight font-bold">Lo que viene</h2>
      {payments.length === 0 ? (
        <>
          <p className="text-sm">Nada por pagar este mes</p>
          <Link to="/recurring" className="mt-auto flex min-h-11 items-center font-semibold underline underline-offset-3">
            Agregar un pago fijo
          </Link>
        </>
      ) : (
        <ul className="mt-auto divide-y divide-[#8a3a49]">
          {payments.slice(0, 2).map((p) => {
            const amount = formatCurrencyShort(p.amount);
            return (
              // En móvil es una fila; desde tableta, la cifra va grande bajo la fecha.
              <li key={p.id} className="@container flex justify-between gap-3 py-3 md:block md:last:pb-0">
                <p className="min-w-0 md:text-sm">{label(p, today)}</p>
                <p
                  className="font-bold whitespace-nowrap text-gold md:mt-1 md:text-[length:var(--figure)] md:leading-none md:tracking-[-0.045em]"
                  style={{ "--figure": `min(2.25rem, ${(100 / (amount.length * 0.6)).toFixed(2)}cqi)` } as React.CSSProperties}
                >
                  {amount}
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
