import { useCallback } from "react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";
import { ChartTooltip } from "./ChartTooltip";
import { formatAxisAmount, formatCurrency,formatDateKey, getPeriodRange, parseDateOnly } from "../../utils/date";
import type { Transaction } from "../../types";
import type { Period } from "../../utils/date";
import { Card } from "../ui/Card";

interface Props {
  transactions: Transaction[];
  period: Period;
  // Prefijo opcional del título, que por defecto solo dice la granularidad.
  title?: string;
  /** Dos barras por intervalo: Entró y Salió. */
  compare?: boolean;
}

interface Totals {
  total: number;
  income: number;
  expense: number;
}

interface Bucket extends Totals {
  label: string;
}

const empty = (): Totals => ({ total: 0, income: 0, expense: 0 });

function add(into: Totals, from: Totals | undefined) {
  if (!from) return;
  into.total += from.total;
  into.income += from.income;
  into.expense += from.expense;
}

type Granularity = "day" | "week" | "month";

const PX_PER_BAR = 28;

// Umbrales dinámicos según el rango real de días (no según el periodo elegido):
// < 3 meses -> día, 3 meses a 1 año -> semana, >= 1 año -> mes.
const WEEK_THRESHOLD_DAYS = 90;
const MONTH_THRESHOLD_DAYS = 365;

// Red de seguridad: si agrupando por mes aún hay más buckets que esto (ej.
// "Todo" con muchos años de historial), se permite scroll en vez de barras
// ilegibles.
const MAX_BUCKETS_BEFORE_SCROLL = 60;

function monthShort(d: Date) {
  return d.toLocaleDateString("es-MX", { month: "short" });
}

function monthLabel(d: Date) {
  return d.toLocaleDateString("es-MX", { month: "short", year: "numeric" });
}

function weekLabel(weekStart: Date, weekEnd: Date): string {
  const sameMonth = weekStart.getMonth() === weekEnd.getMonth() && weekStart.getFullYear() === weekEnd.getFullYear();
  const year = weekEnd.getFullYear();
  if (sameMonth) {
    return `${weekStart.getDate()}–${weekEnd.getDate()} ${monthShort(weekEnd)} ${year}`;
  }
  return `${weekStart.getDate()} ${monthShort(weekStart)} – ${weekEnd.getDate()} ${monthShort(weekEnd)} ${year}`;
}

function granularityFor(start: Date, end: Date): Granularity {
  const spanDays = Math.round((end.getTime() - start.getTime()) / 86_400_000);
  if (spanDays >= MONTH_THRESHOLD_DAYS) return "month";
  if (spanDays >= WEEK_THRESHOLD_DAYS) return "week";
  return "day";
}

function buildBuckets(transactions: Transaction[], period: Period): { buckets: Bucket[]; granularity: Granularity } {
  const totals = new Map<string, Totals>();
  for (const t of transactions) {
    const key = t.date.slice(0, 10); // YYYY-MM-DD
    const day = totals.get(key) ?? empty();
    day.total += t.amount;
    day[t.type] += t.amount;
    totals.set(key, day);
  }

  let start: Date;
  let end: Date;
  if (period === "all") {
    // Desde el día de la transacción más antigua (evita décadas de barras vacías).
    const keys = [...totals.keys()].sort();
    end = new Date();
    start = keys.length ? parseDateOnly(keys[0]) : end;
  } else {
    const r = getPeriodRange(period);
    start = parseDateOnly(r.start_date);
    end = parseDateOnly(r.end_date);
  }

  const granularity = granularityFor(start, end);
  const buckets: Bucket[] = [];

  if (granularity === "day") {
    for (const d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
      const bucket = { label: d.toLocaleDateString("es-MX", { day: "numeric", month: "short" }), ...empty() };
      add(bucket, totals.get(formatDateKey(d)));
      buckets.push(bucket);
    }
  } else if (granularity === "week") {
    for (const weekStart = new Date(start); weekStart <= end; weekStart.setDate(weekStart.getDate() + 7)) {
      const weekEnd = new Date(weekStart);
      weekEnd.setDate(weekEnd.getDate() + 6);
      if (weekEnd > end) weekEnd.setTime(end.getTime());

      const bucket = { label: weekLabel(weekStart, weekEnd), ...empty() };
      for (const d = new Date(weekStart); d <= weekEnd; d.setDate(d.getDate() + 1)) {
        add(bucket, totals.get(formatDateKey(d)));
      }
      buckets.push(bucket);
    }
  } else {
    const cursor = new Date(start.getFullYear(), start.getMonth(), 1);
    const last = new Date(end.getFullYear(), end.getMonth(), 1);
    while (cursor <= last) {
      const monthKey = formatDateKey(cursor).slice(0, 7);
      const bucket = { label: monthLabel(cursor), ...empty() };
      for (const [dateKey, day] of totals) {
        if (dateKey.startsWith(monthKey)) add(bucket, day);
      }
      buckets.push(bucket);
      cursor.setMonth(cursor.getMonth() + 1);
    }
  }
  return { buckets, granularity };
}

const GRANULARITY_TITLE: Record<Granularity, string> = {
  day: "Por día",
  week: "Por semana",
  month: "Por mes",
};

const SERIES = [
  { key: "income", name: "Entró", color: "var(--series-in)" },
  { key: "expense", name: "Salió", color: "var(--series-out)" },
];

/** Lo que dice la gráfica, para quien no la ve. */
function describeChart(heading: string, data: Bucket[], compare: boolean): string {
  const sum = (key: keyof Totals) => formatCurrency(data.reduce((s, b) => s + b[key], 0));
  const totals = compare ? `entró ${sum("income")}, salió ${sum("expense")}` : `total ${sum("total")}`;
  return `Gráfica de barras. ${heading}: ${totals}`;
}

export function TimeBarChart({ transactions, period, title, compare = false }: Props) {
  const { buckets: data, granularity } = buildBuckets(transactions, period);
  // Semana/mes siempre caben sin scroll salvo un historial extremadamente
  // largo; día conserva el comportamiento con scroll de siempre.
  const needsScroll = granularity === "day" || data.length > MAX_BUCKETS_BEFORE_SCROLL;
  const chartWidth = needsScroll ? data.length * PX_PER_BAR : undefined;
  const heading = title ? `${title} · ${GRANULARITY_TITLE[granularity]}` : GRANULARITY_TITLE[granularity];
  // Con scroll se abre en lo más reciente: al principio, hoy quedaba fuera de la vista.
  const showLatest = useCallback(
    (el: HTMLDivElement | null) => {
      if (el && chartWidth) el.scrollLeft = el.scrollWidth;
    },
    [chartWidth],
  );

  return (
    <Card>
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-5 gap-y-1">
        <h2 className="text-[1.3125rem] leading-tight font-bold">{heading}</h2>
        {compare && (
          <ul className="flex gap-4 text-sm">
            {SERIES.map((s) => (
              <li key={s.key} className="flex items-center gap-1.5">
                <span aria-hidden="true" className="h-3 w-3 rounded-full" style={{ backgroundColor: s.color }} />
                {s.name}
              </li>
            ))}
          </ul>
        )}
      </div>
      {transactions.length === 0 ? (
        <p className="text-sm text-muted">Sin movimientos en este periodo.</p>
      ) : (
        // figure y no img: así no se oculta la navegación con teclado de la gráfica.
        <div ref={showLatest} role="figure" aria-label={describeChart(heading, data, compare)} className={needsScroll ? "overflow-x-auto" : ""}>
          <div style={needsScroll ? { width: chartWidth, minWidth: "100%" } : undefined}>
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }} barGap={2}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--line)" />
                <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: "var(--muted)" }} />
                <YAxis
                  width={48}
                  tickLine={false}
                  axisLine={false}
                  tick={{ fontSize: 12, fill: "var(--muted)" }}
                  tickFormatter={formatAxisAmount}
                />
                <Tooltip cursor={{ fill: "var(--ink)", opacity: 0.06 }} content={<ChartTooltip />} />
                {compare ? (
                  SERIES.map((s) => (
                    <Bar key={s.key} dataKey={s.key} name={s.name} fill={s.color} radius={[4, 4, 0, 0]} maxBarSize={32} />
                  ))
                ) : (
                  <Bar dataKey="total" fill="var(--chart)" radius={[4, 4, 0, 0]} maxBarSize={48} />
                )}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </Card>
  );
}
