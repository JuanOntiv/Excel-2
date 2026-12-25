import { formatCurrencyShort, formatDateOnly } from "../../utils/date";
import { Card } from "../ui/Card";

interface MonthRhythmProps {
  days: { date: string; total: number }[]; // del día 1 a hoy
  className?: string;
}

export function MonthRhythm({ days, className = "" }: MonthRhythmProps) {
  const today = days[days.length - 1];
  const spent = days.filter((d) => d.total > 0).sort((a, b) => b.total - a.total);
  const highest = spent[0];
  const highlighted = new Set(spent.filter((d) => d !== today).slice(0, 2).map((d) => d.date));
  const max = highest?.total ?? 0;
  const number = (date: string) => Number(date.slice(8));

  const month = formatDateOnly(today.date, { month: "long" });
  const range = days.length === 1 ? `el 1 de ${month}` : `del 1 al ${days.length} de ${month}`;
  const peak = highest
    ? `hoy llevas ${formatCurrencyShort(today.total)}; el más alto fue el ${number(highest.date)} con ${formatCurrencyShort(highest.total)}`
    : "sin gastos este mes";

  return (
    <Card className={`flex flex-col ${className}`}>
      <div className="flex flex-wrap justify-between gap-x-5 gap-y-1">
        <h2 className="text-[1.3125rem] leading-tight font-bold">El ritmo de tu mes</h2>
        <span className="text-sm">Gasto por día</span>
      </div>
      <div
        role="img"
        aria-label={`Gasto por día, ${range}; ${peak}`}
        className="mt-5 flex min-h-42 flex-1 items-end gap-[clamp(2px,0.5vw,7px)]"
      >
        {days.map((d) => {
          const color =
            d === today ? "bg-gold" : d.total === 0 ? "bg-track" : highlighted.has(d.date) ? "bg-chart" : "bg-bar";
          return (
            <span
              key={d.date}
              className={`min-w-0 flex-1 rounded-lg ${color}`}
              style={{ height: `${d.total > 0 ? Math.max(3, (d.total / max) * 100) : 3}%` }}
            />
          );
        })}
      </div>
      <div className="mt-2.5 flex justify-between gap-2 text-xs">
        <span className="whitespace-nowrap">{formatDateOnly(days[0].date, { day: "numeric", month: "short" })}</span>
        {highest && highest !== today && (
          <span className="text-center">
            El {number(highest.date)} gastaste {formatCurrencyShort(highest.total)}
          </span>
        )}
        <span className="font-semibold whitespace-nowrap">Hoy, {days.length}</span>
      </div>
    </Card>
  );
}
