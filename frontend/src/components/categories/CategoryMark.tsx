import { createElement } from "react";
import { categoryColor } from "../../utils/categoryColor";
import { categoryIcon } from "../../utils/categoryIcon";
import type { Category } from "../../types";

interface CategoryMarkProps {
  category?: Category;
  size?: number;
  /** Fondo de la ficha; por defecto, la ficha neutra. */
  className?: string;
}

// Decorativo: el nombre de la categoría siempre va escrito al lado.
export function CategoryMark({ category, size = 42, className = "bg-chip text-ink" }: CategoryMarkProps) {
  const icon = category ? categoryIcon(category) : null;
  return (
    <span
      aria-hidden="true"
      className={`relative grid shrink-0 place-items-center rounded-chip font-bold ${className}`}
      style={{ width: size, height: size }}
    >
      {icon ? createElement(icon, { size: 20 }) : (category?.name.trim().charAt(0).toUpperCase() ?? "?")}
      {category && (
        <span
          data-dot
          className="absolute -right-0.5 -bottom-0.5 h-3 w-3 rounded-full border-2 border-card"
          style={{ backgroundColor: categoryColor(category.id, category.color) }}
        />
      )}
    </span>
  );
}
