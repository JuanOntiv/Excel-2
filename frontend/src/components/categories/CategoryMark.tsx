import { createElement } from "react";
import { categoryColor, inkOn } from "../../utils/categoryColor";
import { categoryIcon } from "../../utils/categoryIcon";
import type { Category } from "../../types";

interface CategoryMarkProps {
  category?: Pick<Category, "id" | "name" | "user_id" | "color" | "icon">;
  size?: number;
}

// Decorativo: el nombre de la categoría siempre va escrito al lado.
export function CategoryMark({ category, size = 42 }: CategoryMarkProps) {
  const icon = category ? categoryIcon(category) : null;
  const color = category ? categoryColor(category.id, category.color) : null;
  return (
    <span
      aria-hidden="true"
      className={`grid shrink-0 place-items-center rounded-chip font-bold ${color ? "" : "bg-chip text-ink"}`}
      style={{ width: size, height: size, ...(color && { backgroundColor: color, color: inkOn(color) }) }}
    >
      {icon ? createElement(icon, { size: 20 }) : (category?.name.trim().charAt(0).toUpperCase() || "?")}
    </span>
  );
}
