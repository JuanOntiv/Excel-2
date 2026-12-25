// Día local en YYYY-MM-DD. toISOString() convierte a UTC y, por la tarde en
// México, devuelve el día siguiente.
export function formatDateKey(d: Date): string {
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
}

export function todayKey(): string {
  return formatDateKey(new Date());
}

// Para fechas de calendario de la API, con o sin hora. new Date("YYYY-MM-DD")
// las interpreta en UTC y al oeste de Greenwich muestra el día anterior.
export function parseDateOnly(value: string): Date {
  return new Date(value.slice(0, 10) + "T00:00:00");
}

export function formatDateOnly(value: string, options?: Intl.DateTimeFormatOptions): string {
  return parseDateOnly(value).toLocaleDateString("es-MX", options);
}

/** "Hoy", "Ayer" o la fecha; el año solo si no es el actual. */
export function formatDayLabel(value: string, today: string): string {
  const date = value.slice(0, 10);
  const yesterday = parseDateOnly(today);
  yesterday.setDate(yesterday.getDate() - 1);
  if (date === today) return "Hoy";
  if (date === formatDateKey(yesterday)) return "Ayer";
  const sameYear = date.slice(0, 4) === today.slice(0, 4);
  return formatDateOnly(date, { day: "numeric", month: "long", year: sameYear ? undefined : "numeric" });
}

/** Monto de un movimiento con signo: +$1.00 si entró, −$1.00 si salió. */
export function formatSignedCurrency(amount: number, type: "income" | "expense"): string {
  return (type === "income" ? "+" : "−") + formatCurrency(amount);
}

// ---------------------------------------------------------------------------
// Periodos seleccionables en la vista de Movimientos.
// ---------------------------------------------------------------------------

export type Period = "week" | "month" | "quarter" | "half" | "year" | "all";

export interface PeriodRange {
  start_date: string;
  end_date: string;
}

export const PERIOD_OPTIONS: { value: Period; label: string }[] = [
  { value: "week", label: "Semana" },
  { value: "month", label: "Mes" },
  { value: "quarter", label: "3 meses" },
  { value: "half", label: "6 meses" },
  { value: "year", label: "1 año" },
  { value: "all", label: "Todo" },
];

// Texto para adjuntar a un sustantivo ("Ingresos ${...}") describiendo el
// periodo seleccionado.
export const PERIOD_NOUN: Record<Period, string> = {
  week: "de la semana",
  month: "del mes",
  quarter: "de 3 meses",
  half: "de 6 meses",
  year: "del año",
  all: "(todo el periodo)",
};

// Texto para la comparación ("vs. ${...}") en las tarjetas con delta.
export const PERIOD_COMPARISON_LABEL: Record<Period, string> = {
  week: "semana anterior",
  month: "mes anterior",
  quarter: "trimestre anterior",
  half: "semestre anterior",
  year: "año anterior",
  all: "periodo anterior",
};

function addDays(d: Date, n: number): Date {
  const copy = new Date(d);
  copy.setDate(copy.getDate() + n);
  return copy;
}

function addMonths(d: Date, n: number): Date {
  const copy = new Date(d);
  copy.setMonth(copy.getMonth() + n);
  return copy;
}

// Punto de inicio de una ventana de `period` de duración que TERMINA en `from`
// (inclusive). Todos los periodos son ventanas móviles de duración fija, no
// rangos alineados al calendario: "Mes" = últimos 30 días a partir de hoy, no
// "del 1 al día actual del mes".
function periodStart(from: Date, period: Period): Date {
  switch (period) {
    case "week":
      return addDays(from, -6);
    case "month":
      return addMonths(from, -1);
    case "quarter":
      return addMonths(from, -3);
    case "half":
      return addMonths(from, -6);
    case "year":
      return addMonths(from, -12);
    case "all":
    default:
      return new Date(2000, 0, 1);
  }
}

// Rango de fechas del periodo actual: ventana móvil que siempre termina hoy.
export function getPeriodRange(period: Period): PeriodRange {
  const end = new Date();
  const start = periodStart(end, period);
  return { start_date: formatDateKey(start), end_date: formatDateKey(end) };
}

// Rango del periodo INMEDIATAMENTE anterior (para comparar): misma duración,
// terminando justo un día antes de que empiece el periodo actual. null =
// "todo", que no tiene periodo previo.
export function getPreviousPeriodRange(period: Period): PeriodRange | null {
  if (period === "all") return null;

  const currentStart = parseDateOnly(getPeriodRange(period).start_date);
  const end = addDays(currentStart, -1);
  const start = periodStart(end, period);

  return { start_date: formatDateKey(start), end_date: formatDateKey(end) };
}

export function formatCurrency(amount: number): string {
  // Formato numerico neutral (sin atar la app a una moneda especifica):
  // agrupacion/decimales de es-MX con un simbolo $ generico antepuesto.
  // El signo va antes del simbolo (-$1,234.00), no despues.
  const formatted = new Intl.NumberFormat("es-MX", {
    style: "decimal",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Math.abs(amount));
  return (amount < 0 ? "-$" : "$") + formatted;
}

/** Marca corta de un eje de montos: un decimal para que dos marcas no digan lo mismo. */
export function formatAxisAmount(value: number): string {
  if (Math.abs(value) >= 1_000_000) return `$${Math.round(value / 100_000) / 10}M`;
  return Math.abs(value) >= 1000 ? `$${Math.round(value / 100) / 10}k` : `$${value}`;
}

// Para las cifras grandes: omite los centavos solo si son cero.
export function formatCurrencyShort(amount: number): string {
  return formatCurrency(amount).replace(/\.00$/, "");
}
