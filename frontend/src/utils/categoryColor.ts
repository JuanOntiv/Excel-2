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

/** Tinta del icono sobre un color `#rrggbb`: blanca mientras conserve contraste 3:1. */
export function inkOn(color: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(color.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return 1.05 / (luminance + 0.05) >= 3 ? "#ffffff" : "#17191c";
}
