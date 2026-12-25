import { CATEGORY_PALETTE } from "./categoryPalette";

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

export function categoryColor(categoryId: string, color: string | null | undefined): string {
  return color ?? fallbackCategoryColor(categoryId);
}
