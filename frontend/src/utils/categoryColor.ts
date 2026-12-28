import type { Category } from "../types";
import { CATEGORY_PALETTE } from "./categoryPalette";

// Color de siempre de las categorías de Finsy (nombres de backend/app/scripts/seed_categories.py).
// Los ingresos van de verde a azul; el rojo queda solo para Salud.
const DEFAULTS: Record<string, string> = {
  Salario: "#15803d",
  Freelance: "#0f766e",
  Inversiones: "#2563eb",
  "Otro ingreso": "#5f7f1f",
  Comida: "#ea580c",
  Transporte: "#3f5f8a",
  Vivienda: "#9a3412",
  Servicios: "#f59e0b",
  Salud: "#dc2626",
  Entretenimiento: "#7c3aed",
  Viajes: "#0284c7",
  Educación: "#3730a3",
  Vestimenta: "#a16207",
  "Otro gasto": "#78716c",
};

// Paleta usada como respaldo para categorías sin color propio asignado
// (columna `color` en `UserCategoryPreference` en null). Compartida por la
// página de categorías, las tablas y las gráficas para que una misma
// categoría se vea siempre del mismo color en toda la app.
function hashString(value: string): number {
  let hash = 0;
  for (let i = 0; i < value.length; i++) {
    hash = (hash * 31 + value.charCodeAt(i)) >>> 0;
  }
  return hash;
}

// Color determinístico por id: la misma categoría siempre cae en el mismo
// color del fallback, sin importar orden o posición en la lista donde se dibuje.
export function fallbackCategoryColor(categoryId: string): string {
  return CATEGORY_PALETTE[hashString(categoryId) % CATEGORY_PALETTE.length];
}

/** El elegido; si no hay, el de siempre en las de Finsy y uno fijo por id en las propias. */
export function categoryColor({ id, name, user_id, color }: Pick<Category, "id" | "name" | "user_id" | "color">): string {
  if (color) return color;
  return user_id === null && Object.hasOwn(DEFAULTS, name) ? DEFAULTS[name] : fallbackCategoryColor(id);
}

/** Tinta del icono sobre un color `#rrggbb`: blanca mientras conserve contraste 3:1. */
export function inkOn(color: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(color.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return 1.05 / (luminance + 0.05) >= 3 ? "#ffffff" : "#17191c";
}
