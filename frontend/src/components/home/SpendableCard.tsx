import type { Spendable } from "../../store/monthSelectors";
import { formatCurrencyShort } from "../../utils/date";
import { Card } from "../ui/Card";
import { BigFigure } from "./BigFigure";

interface SpendableCardProps {
  spendable: Spendable;
  hasPayments: boolean;
  className?: string;
}

export function SpendableCard({ spendable, hasPayments, className = "" }: SpendableCardProps) {
  const { balance, upcoming, available, perDay } = spendable;
  const share = balance > 0 ? Math.min(100, Math.max(0, (available / balance) * 100)) : 0;

  return (
    <Card tone="hero" className={`relative flex flex-col overflow-hidden ${className}`}>
      {/* Las barras de la marca, solo de adorno. */}
      <svg
        viewBox="0 0 100 100"
        aria-hidden="true"
        className="absolute right-5 bottom-0 w-21 md:w-[min(30%,11.875rem)]"
      >
        <rect x="4" y="62" width="17" height="38" rx="4" className="fill-[#2b2f34] dark:fill-[#363b42]" />
        <rect x="28" y="44" width="17" height="56" rx="4" className="fill-gold" />
        <rect x="52" y="24" width="17" height="76" rx="4" fill="#741c2d" />
        <rect x="76" y="2" width="17" height="98" rx="4" className="fill-lime" />
      </svg>

      <div className="relative flex min-h-[15.5rem] flex-1 flex-col">
        <h2 className="text-[1.3125rem] leading-tight font-bold">Puedes gastar</h2>
        {perDay === null ? (
          <p className="mt-3 mb-6 text-[clamp(1.75rem,3vw,2.5rem)] leading-tight font-bold">
            {hasPayments ? "Te faltan" : "Gastaste"}{" "}
            <span className="whitespace-nowrap">{formatCurrencyShort(-available)}</span>{" "}
            {hasPayments ? "para cubrir tus pagos" : "más de lo que tienes"}
          </p>
        ) : (
          <>
            <div className="mt-2.5 mb-3">
              <BigFigure text={formatCurrencyShort(available)} max="clamp(4.75rem,7vw,6.25rem)" />
            </div>
            <p className="mb-6 max-w-[72%] md:max-w-[62%]">
              {hasPayments ? "Ya descontamos lo que falta por pagar este mes." : "No te queda nada por pagar este mes."}{" "}
              Son unos {formatCurrencyShort(perDay)} al día.
            </p>
          </>
        )}
        <div className="mt-auto max-w-[72%] md:max-w-[min(26rem,62%)]">
          <div aria-hidden="true" className="h-3.5 overflow-hidden rounded-full bg-[#4a4e55] dark:bg-[#565b64]">
            <div className="h-full rounded-full bg-lime" style={{ width: `${share}%` }} />
          </div>
          <div className="mt-2 flex flex-wrap justify-between gap-x-3 text-sm">
            <span>Tienes {formatCurrencyShort(balance)}</span>
            <span>Por pagar {formatCurrencyShort(upcoming)}</span>
          </div>
        </div>
      </div>
    </Card>
  );
}
