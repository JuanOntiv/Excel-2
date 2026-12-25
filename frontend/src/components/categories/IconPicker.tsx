import { createElement, useState } from "react";
import { fieldClass } from "../ui/fieldClass";
import { searchIcons } from "../../utils/categoryIcon";
import type { Category } from "../../types";
import { CategoryMark } from "./CategoryMark";

interface IconPickerProps {
  category: Pick<Category, "id" | "name" | "user_id" | "color" | "icon">; // para la vista previa
  value: string | null;
  onChange: (icon: string | null) => void;
}

const OPTION = "grid h-11 w-11 place-items-center rounded-chip";

export function IconPicker({ category, value, onChange }: IconPickerProps) {
  const [query, setQuery] = useState("");
  const groups = searchIcons(query);

  return (
    <fieldset className="flex min-w-0 flex-col gap-2">
      <legend className="mb-2 text-sm font-semibold text-ink">Icono</legend>
      <div className="flex items-center gap-3">
        <span data-testid="vista-previa">
          <CategoryMark category={{ ...category, icon: value }} size={52} />
        </span>
        <span className="min-w-0 flex-1 font-semibold">{category.name || "Tu categoría"}</span>
        {/* Antes del buscador: el primer foco de la ventana no debe abrir el teclado del teléfono. */}
        <button
          type="button"
          aria-pressed={value === null}
          onClick={() => onChange(null)}
          className={`min-h-11 shrink-0 rounded-control px-3 text-sm font-semibold ${value === null ? "bg-chip" : "text-muted hover:bg-chip"}`}
        >
          {category.user_id === null ? "El de siempre" : "Usar la inicial"}
        </button>
      </div>
      <input
        type="search"
        aria-label="Buscar icono"
        placeholder="Buscar: perro, gasolina..."
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        // Enter aquí no debe enviar el formulario de la categoría.
        onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
        className={fieldClass}
      />
      <div className="max-h-56 overflow-y-auto overscroll-contain rounded-control border border-line p-2">
        {groups.length === 0 && <p className="py-4 text-center text-sm text-muted">No hay iconos con ese nombre.</p>}
        {groups.map((g) => (
          <div key={g.title} role="group" aria-label={g.title}>
            <p className="px-1 py-1 text-xs font-semibold text-muted">{g.title}</p>
            <div className="flex flex-wrap gap-1">
              {g.icons.map((o) => (
                <button
                  key={o.key}
                  type="button"
                  aria-label={o.label}
                  title={o.label}
                  aria-pressed={value === o.key}
                  onClick={() => onChange(o.key)}
                  className={`${OPTION} ${value === o.key ? "bg-ink text-card" : "hover:bg-chip"}`}
                >
                  {createElement(o.icon, { size: 20, "aria-hidden": true })}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </fieldset>
  );
}
