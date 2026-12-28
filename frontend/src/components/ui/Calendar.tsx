import { useEffect, useRef, useState } from "react";
import type { KeyboardEvent, MouseEvent } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { formatDateKey, formatDateOnly, parseDateOnly, todayKey } from "../../utils/date";
import { Button } from "./Button";
import { Select } from "./Select";

const MONTHS = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];
const WEEKDAYS = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"];
const YEAR_SPAN = 10;
const NAV_CLASS = "inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-control hover:bg-chip";

// Columna del día en una semana que empieza en lunes.
const weekday = (date: Date) => (date.getDay() + 6) % 7;

function addDays(key: string, days: number): string {
  const date = parseDateOnly(key);
  date.setDate(date.getDate() + days);
  return formatDateKey(date);
}

// Mismo día en otro mes, o el último si ese mes es más corto.
function addMonths(key: string, months: number): string {
  const date = parseDateOnly(key);
  const day = date.getDate();
  date.setDate(1);
  date.setMonth(date.getMonth() + months);
  date.setDate(Math.min(day, new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate()));
  return formatDateKey(date);
}

interface CalendarProps {
  value: string;
  required?: boolean;
  onSelect: (value: string) => void;
  onClose: () => void;
}

export function Calendar({ value, required, onSelect, onClose }: CalendarProps) {
  const today = todayKey();
  // El día con el foco del teclado; su mes es el que se ve.
  const [cursor, setCursor] = useState(value || today);
  const ref = useRef<HTMLDivElement>(null);
  const focusDay = useRef(true);

  useEffect(() => {
    if (!focusDay.current) return;
    focusDay.current = false;
    const day = ref.current?.querySelector<HTMLElement>(`[data-date="${cursor}"]`);
    day?.focus({ preventScroll: true });
    // Si el menú no cabe entero, el día enfocado no puede quedar oculto.
    day?.scrollIntoView?.({ block: "nearest" });
  }, [cursor]);

  const shown = parseDateOnly(cursor);
  const year = shown.getFullYear();
  const month = shown.getMonth();

  const thisYear = Number(today.slice(0, 4));
  const valueYear = value ? Number(value.slice(0, 4)) : thisYear;
  const firstYear = Math.min(thisYear - YEAR_SPAN, valueYear, year);
  const lastYear = Math.max(thisYear + YEAR_SPAN, valueYear, year);
  const years = Array.from({ length: lastYear - firstYear + 1 }, (_, i) => String(firstYear + i));

  // Siempre seis semanas, para que el menú no cambie de alto al pasar de mes.
  const offset = weekday(new Date(year, month, 1));
  const days = new Date(year, month + 1, 0).getDate();
  const weeks = Array.from({ length: 6 }, (_, week) =>
    Array.from({ length: 7 }, (_, column) => {
      const day = week * 7 + column - offset + 1;
      return day >= 1 && day <= days ? formatDateKey(new Date(year, month, day)) : null;
    }),
  );

  function onGridKeyDown(event: KeyboardEvent) {
    const column = weekday(shown);
    const moves: Record<string, () => string> = {
      ArrowLeft: () => addDays(cursor, -1),
      ArrowRight: () => addDays(cursor, 1),
      ArrowUp: () => addDays(cursor, -7),
      ArrowDown: () => addDays(cursor, 7),
      Home: () => addDays(cursor, -column),
      End: () => addDays(cursor, 6 - column),
      PageUp: () => addMonths(cursor, -1),
      PageDown: () => addMonths(cursor, 1),
    };
    if (!Object.hasOwn(moves, event.key)) return;
    event.preventDefault();
    focusDay.current = true;
    setCursor(moves[event.key]());
  }

  // Escape y Tab se quedan aquí: la ventana que contiene el campo no debe recibirlos.
  function onKeyDown(event: KeyboardEvent) {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      onClose();
    } else if (event.key === "Tab") {
      event.preventDefault();
      event.stopPropagation();
      const items = [...ref.current!.querySelectorAll<HTMLButtonElement>("button:not([disabled])")].filter(
        (item) => item.tabIndex !== -1,
      );
      const index = items.indexOf(document.activeElement as HTMLButtonElement);
      const step = event.shiftKey ? -1 : 1;
      items[(index + step + items.length) % items.length].focus();
    }
  }

  function step(event: MouseEvent<HTMLButtonElement>, months: number) {
    // Safari no enfoca los botones al pulsarlos y el teclado se quedaría fuera.
    event.currentTarget.focus();
    setCursor(addMonths(cursor, months));
  }

  return (
    <div ref={ref} role="dialog" aria-label="Calendario" onKeyDown={onKeyDown} className="py-2 min-[360px]:px-2">
      {/* En pantallas estrechas el mes y el año bajan a su fila: "Septiembre" no cabe entre las flechas. */}
      <div className="flex flex-wrap items-center justify-between gap-1 px-1 min-[360px]:flex-nowrap min-[360px]:px-0">
        <button type="button" aria-label="Mes anterior" className={NAV_CLASS} onClick={(e) => step(e, -1)}>
          <ChevronLeft size={20} aria-hidden="true" />
        </button>
        <div className="order-last flex w-full gap-1 min-[360px]:order-none min-[360px]:w-auto min-[360px]:min-w-0 min-[360px]:flex-1">
          <div className="min-w-0 flex-1">
            <Select
              aria-label="Mes"
              value={String(month)}
              options={MONTHS.map((label, index) => ({ value: String(index), label }))}
              onChange={(next) => setCursor(addMonths(cursor, Number(next) - month))}
            />
          </div>
          <div className="w-24 shrink-0">
            <Select
              aria-label="Año"
              value={String(year)}
              options={years.map((option) => ({ value: option, label: option }))}
              onChange={(next) => setCursor(addMonths(cursor, (Number(next) - year) * 12))}
            />
          </div>
        </div>
        <button type="button" aria-label="Mes siguiente" className={NAV_CLASS} onClick={(e) => step(e, 1)}>
          <ChevronRight size={20} aria-hidden="true" />
        </button>
      </div>

      <p aria-live="polite" className="sr-only">{`${MONTHS[month]} de ${year}`}</p>

      <table role="grid" aria-label={`${MONTHS[month]} de ${year}`} className="mt-2 w-full border-collapse">
        <thead>
          <tr>
            {WEEKDAYS.map((name) => (
              <th key={name} scope="col" aria-label={name} className="pb-1 text-xs font-semibold text-muted">
                {name.slice(0, 2)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody onKeyDown={onGridKeyDown}>
          {weeks.map((week, index) => (
            <tr key={index}>
              {week.map((key, column) => (
                <td key={column} role="gridcell" aria-selected={key ? key === value : undefined} className="h-11 p-0">
                  {key && (
                    <button
                      type="button"
                      data-date={key}
                      tabIndex={key === cursor ? 0 : -1}
                      aria-label={formatDateOnly(key, { day: "numeric", month: "long", year: "numeric" })}
                      aria-current={key === today ? "date" : undefined}
                      className={`min-h-11 w-full min-w-10 rounded-chip ${
                        key === value ? "bg-ink font-bold text-card" : "hover:bg-chip"
                      } ${key === today ? "border border-ink font-bold" : ""}`}
                      onClick={() => onSelect(key)}
                    >
                      {Number(key.slice(8))}
                    </button>
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>

      <div className="mt-2 flex justify-between gap-2 px-1 min-[360px]:px-0">
        <Button variant="secondary" onClick={() => onSelect(today)}>Hoy</Button>
        {!required && <Button variant="ghost" onClick={() => onSelect("")}>Borrar</Button>}
      </div>
    </div>
  );
}
