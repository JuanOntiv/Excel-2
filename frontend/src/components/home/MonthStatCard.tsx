import type { ReactNode } from "react";
import { formatCurrencyShort } from "../../utils/date";
import { Card } from "../ui/Card";
import { BigFigure } from "./BigFigure";

interface MonthStatCardProps {
  title: string;
  amount: number;
  caption: ReactNode;
  bars: number[];
  barClass: string;
  className?: string;
}

export function MonthStatCard({ title, amount, caption, bars, barClass, className = "" }: MonthStatCardProps) {
  const max = Math.max(0, ...bars);
  return (
    <Card className={`flex flex-col ${className}`}>
      <h2 className="text-lg font-bold">{title}</h2>
      <div className="mt-2 mb-1.5 md:mt-4 md:mb-2">
        <BigFigure text={formatCurrencyShort(amount)} max="clamp(1.8125rem,3.4vw,2.75rem)" />
      </div>
      <p className="text-sm">{caption}</p>
      <div aria-hidden="true" className="mt-auto hidden h-18 items-end gap-1.5 pt-4 md:flex">
        {bars.map((value, i) => (
          <span
            key={i}
            className={`flex-1 rounded-[7px] ${value > 0 ? barClass : "bg-track"}`}
            style={{ height: `${value > 0 ? Math.max(8, (value / max) * 100) : 8}%` }}
          />
        ))}
      </div>
    </Card>
  );
}
