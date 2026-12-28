import { useId, useRef, useState } from "react";
import type { Ref } from "react";
import { AlertCircle, CalendarDays } from "lucide-react";
import { useIsTouch } from "../../hooks/useIsTouch";
import { formatDateKey, parseDateOnly } from "../../utils/date";
import { Calendar } from "./Calendar";
import { fieldClass } from "./fieldClass";
import { Popover } from "./Popover";

const WARNING = "Escribe la fecha como dd/mm/aaaa.";

// "AAAA-MM-DD" como "dd/mm/aaaa".
const toText = (value: string) => value.slice(0, 10).split("-").reverse().join("/");

/** "AAAA-MM-DD" si el texto es una fecha real con año de 4 cifras; si no, "". */
function toValue(text: string): string {
  const match = /^(\d{1,2})\/(\d{1,2})\/([1-9]\d{3})$/.exec(text);
  if (!match) return "";
  const [, day, month, year] = match;
  const key = `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
  const date = parseDateOnly(key);
  // El 31/02 no existe: o no se lee, o se corre a marzo.
  return !Number.isNaN(date.getTime()) && formatDateKey(date) === key ? key : "";
}

// Pone las barras al teclear cifras seguidas, sin mover las que se escriban a mano.
function mask(raw: string): string {
  // Pegada como AAAA-MM-DD.
  const iso = /^\s*(\d{4}-\d{2}-\d{2})\s*$/.exec(raw);
  if (iso) return toText(iso[1]);

  let clean = raw.replace(/[-. ]/g, "/").replace(/[^\d/]/g, "");
  // Al pegar suelen venir separadores de más al principio o después del año. Con dos barras, la
  // primera parte vacía es un día que se está reescribiendo y se conserva.
  while (clean.startsWith("/") && clean.split("/").length > 3) clean = clean.slice(1);
  clean = clean.replace(/^(\d*\/\d*\/\d+)\/+$/, "$1");
  // Con las dos barras puestas se está corrigiendo: no se reparte ni se recorta nada.
  // Lo que sobre se queda a la vista y la fecha no se lee.
  if (clean.split("/").length > 2) return clean;

  const parts = [""];
  for (const char of clean) {
    const last = parts.length - 1;
    if (char === "/") {
      if (parts[last] && parts.length < 3) parts.push("");
    } else if (parts.length < 3 && parts[last].length === 2) {
      parts.push(char);
    } else if (parts[last].length < 4) {
      parts[last] += char;
    }
  }
  return parts.join("/");
}

interface DateFieldProps {
  /** "" o "AAAA-MM-DD". */
  value: string;
  onChange: (value: string) => void;
  /** Avisa si hay texto que no se lee como fecha (el valor es "" y no es un campo vacío). */
  onUnreadableChange?: (unreadable: boolean) => void;
  required?: boolean;
  disabled?: boolean;
  id?: string;
  /** La caja de texto, para llevar el foco al campo. */
  ref?: Ref<HTMLInputElement>;
  "aria-describedby"?: string;
  "aria-invalid"?: true;
}

export function DateField({ value, onChange, onUnreadableChange, required, disabled, ref, ...aria }: DateFieldProps) {
  const isTouch = useIsTouch();
  const warningId = useId();
  const anchorRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [text, setText] = useState(() => toText(value));
  const [seen, setSeen] = useState(value);
  const [left, setLeft] = useState(false);
  const [open, setOpen] = useState(false);

  // El texto sigue al valor cuando cambia desde fuera; lo que se está tecleando no se toca.
  if (value !== seen) {
    setSeen(value);
    if (value !== toValue(text)) setText(toText(value));
  }
  if (open && disabled) setOpen(false);

  // Si el formulario ya marca el campo, habla su mensaje y no se repite el aviso.
  const invalid = left && !aria["aria-invalid"] && text !== "" && toValue(text) === "";

  function close() {
    setOpen(false);
    buttonRef.current?.focus();
  }

  function select(next: string) {
    setText(toText(next));
    onChange(next);
    onUnreadableChange?.(false);
    close();
  }

  // En táctil, el selector de fecha del sistema.
  if (isTouch) {
    return (
      <input
        {...aria}
        ref={ref}
        type="date"
        value={value}
        disabled={disabled}
        aria-required={required || undefined}
        className={fieldClass}
        onChange={(event) => {
          onChange(event.target.value);
          onUnreadableChange?.(false);
        }}
      />
    );
  }

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <div ref={anchorRef} className="flex gap-2">
        <input
          {...aria}
          ref={ref}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          placeholder="dd/mm/aaaa"
          value={text}
          disabled={disabled}
          aria-required={required || undefined}
          aria-invalid={invalid || aria["aria-invalid"]}
          aria-describedby={[aria["aria-describedby"], invalid && warningId].filter(Boolean).join(" ") || undefined}
          className={`${fieldClass} min-w-0 flex-1`}
          onChange={(event) => {
            const next = mask(event.target.value);
            setLeft(false);
            setText(next);
            onChange(toValue(next));
            onUnreadableChange?.(next !== "" && toValue(next) === "");
          }}
          onFocus={() => setOpen(false)}
          onBlur={() => {
            setLeft(true);
            const key = toValue(text);
            if (key) setText(toText(key));
          }}
        />
        <button
          ref={buttonRef}
          type="button"
          aria-label="Abrir calendario"
          aria-haspopup="dialog"
          aria-expanded={open}
          disabled={disabled}
          className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-control border border-field bg-card text-ink disabled:opacity-50"
          onClick={() => (open ? close() : setOpen(true))}
        >
          <CalendarDays size={18} aria-hidden="true" />
        </button>
      </div>
      {invalid && (
        <p id={warningId} className="flex items-start gap-1.5 text-xs font-semibold text-danger">
          <AlertCircle size={16} aria-hidden="true" className="shrink-0" />
          {WARNING}
        </p>
      )}
      {/* Margen de 4 px: en 320 px hacen falta 310 para los siete días de 44 px y el borde. */}
      {open && !disabled && (
        <Popover
          anchorRef={anchorRef}
          onClose={() => setOpen(false)}
          margin={4}
          className="w-92 max-w-[calc(100vw-0.5rem)]"
        >
          <Calendar value={value} required={required} onSelect={select} onClose={close} />
        </Popover>
      )}
    </div>
  );
}
