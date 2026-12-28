import { useEffect, useId, useRef, useState } from "react";
import type { KeyboardEvent, Ref } from "react";
import { Check, ChevronDown } from "lucide-react";
import { useIsTouch } from "../../hooks/useIsTouch";
import { fieldClass } from "./fieldClass";
import { Popover } from "./Popover";

export interface SelectOption {
  value: string;
  label: string;
}

interface SelectProps {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  disabled?: boolean;
  required?: boolean;
  /** Texto para un valor que ya no está en la lista (algo borrado). */
  missingLabel?: string;
  id?: string;
  /** El control, para llevar el foco al campo. */
  ref?: Ref<HTMLElement>;
  "aria-label"?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: true;
}

const SEARCH_RESET_MS = 500;
const MENU_MAX_HEIGHT = 288;

const normalize = (text: string) => text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

// Va dentro del menú: Popover lo monta después, y aquí la opción ya existe y el alto está puesto.
function ScrollToOption({ id }: { id: string }) {
  useEffect(() => {
    document.getElementById(id)?.scrollIntoView?.({ block: "nearest" });
  }, [id]);
  return null;
}

export function Select({ value, onChange, options, disabled, required, missingLabel, ref, ...aria }: SelectProps) {
  const isTouch = useIsTouch();
  const listId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const search = useRef({ text: "", at: 0 });
  const [open, setOpen] = useState(false);
  // Se guarda el valor y no la posición: las opciones pueden cambiar con la lista abierta.
  const [activeValue, setActiveValue] = useState(value);

  // Al deshabilitarse se cierra del todo, para que no reaparezca al habilitarse.
  if (open && disabled) setOpen(false);
  const expanded = open && !disabled;
  const selected = options.find((option) => option.value === value);
  const shownLabel = selected?.label ?? (value ? missingLabel : undefined);
  const activeIndex = Math.max(0, options.findIndex((option) => option.value === activeValue));
  const activeId = expanded && options.length > 0 ? `${listId}-${activeIndex}` : undefined;

  function show(next = value) {
    setActiveValue(next);
    setOpen(true);
  }

  function choose(next: string) {
    setOpen(false);
    if (next !== value) onChange(next);
  }

  function move(index: number) {
    const option = options[Math.min(Math.max(index, 0), options.length - 1)];
    show(option?.value);
  }

  function onKeyDown(event: KeyboardEvent) {
    const { key } = event;
    if (key === "Tab") {
      setOpen(false);
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey) return;

    const searching = search.current.text !== "" && Date.now() - search.current.at < SEARCH_RESET_MS;

    if (key === "Escape") {
      if (!expanded) return;
      // Que no llegue a la ventana que contiene el campo.
      event.stopPropagation();
      setOpen(false);
    } else if (key === "Enter" || (key === " " && !searching)) {
      if (!expanded) show();
      else if (options.length > 0) choose(options[activeIndex].value);
      else setOpen(false);
    } else if (key === "ArrowDown" || key === "ArrowUp") {
      if (!expanded) show();
      else move(activeIndex + (key === "ArrowDown" ? 1 : -1));
    } else if (key === "Home") {
      move(0);
    } else if (key === "End") {
      move(options.length - 1);
    } else if (key.length === 1) {
      const text = (searching ? search.current.text : "") + normalize(key);
      search.current = { text, at: Date.now() };
      // La misma letra repetida recorre las opciones que empiezan por ella, desde la actual.
      const repeated = [...text].every((char) => char === text[0]);
      const from = repeated ? (expanded ? activeIndex : options.findIndex((option) => option.value === value)) + 1 : 0;
      const prefix = repeated ? text[0] : text;
      const match = [...options.slice(from), ...options.slice(0, from)].find((option) =>
        normalize(option.label).startsWith(prefix),
      );
      if (match) show(match.value);
      else if (!expanded) show();
    } else {
      return;
    }
    event.preventDefault();
  }

  // En táctil, la lista del sistema.
  if (isTouch) {
    return (
      <select
        {...aria}
        ref={ref as Ref<HTMLSelectElement> | undefined}
        value={value}
        disabled={disabled}
        aria-required={required || undefined}
        className={fieldClass}
        onChange={(event) => onChange(event.target.value)}
      >
        {/* Sin esto, el navegador mostraría la primera opción como si estuviera elegida. */}
        {!selected && <option value={value} hidden>{shownLabel}</option>}
        {options.map((option) => (
          <option key={option.value} value={option.value}>{option.label}</option>
        ))}
      </select>
    );
  }

  return (
    <>
      <button
        {...aria}
        ref={(node) => {
          triggerRef.current = node;
          if (typeof ref === "function") ref(node);
          else if (ref) ref.current = node;
        }}
        type="button"
        role="combobox"
        value={value}
        disabled={disabled}
        aria-expanded={expanded}
        aria-controls={expanded ? listId : undefined}
        aria-activedescendant={activeId}
        aria-required={required || undefined}
        className={`${fieldClass} flex items-center justify-between gap-2 text-left`}
        onClick={(event) => {
          // Safari no enfoca los botones al pulsarlos y el teclado se quedaría fuera.
          event.currentTarget.focus();
          if (expanded) setOpen(false);
          else show();
        }}
        onKeyDown={onKeyDown}
        onBlur={() => setOpen(false)}
        // Firefox pulsa el botón al soltar el espacio aunque se cancele al bajar.
        onKeyUp={(event) => {
          if (event.key === " ") event.preventDefault();
        }}
      >
        <span className="min-w-0 truncate">{shownLabel}</span>
        <ChevronDown size={18} aria-hidden="true" className="shrink-0 text-muted" />
      </button>
      {expanded && (
        <Popover
          anchorRef={triggerRef}
          onClose={() => setOpen(false)}
          matchWidth
          maxHeight={MENU_MAX_HEIGHT}
        >
          {activeId && <ScrollToOption id={activeId} />}
          <div
            id={listId}
            role="listbox"
            aria-label={aria["aria-label"]}
            aria-labelledby={aria["aria-label"] ? undefined : aria.id}
            className="p-1"
          >
            {options.map((option, index) => (
              <div
                key={option.value}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={option.value === value}
                className={`flex min-h-11 cursor-pointer items-center justify-between gap-2 rounded-chip px-3 py-2 wrap-anywhere ${index === activeIndex ? "bg-chip" : ""}`}
                onMouseMove={() => setActiveValue(option.value)}
                onClick={() => choose(option.value)}
              >
                {option.label}
                {option.value === value && <Check size={18} aria-hidden="true" className="shrink-0" />}
              </div>
            ))}
          </div>
        </Popover>
      )}
    </>
  );
}
