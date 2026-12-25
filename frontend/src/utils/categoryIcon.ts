import {
  Banknote,
  Car,
  Clapperboard,
  Coins,
  GraduationCap,
  HeartPulse,
  House,
  Laptop,
  Plane,
  Receipt,
  Shirt,
  TrendingUp,
  Utensils,
  Zap,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { Category } from "../types";

// Nombres de backend/app/scripts/seed_categories.py: las categorías no guardan icono.
const ICONS: Record<string, LucideIcon> = {
  Salario: Banknote,
  Freelance: Laptop,
  Inversiones: TrendingUp,
  "Otro ingreso": Coins,
  Comida: Utensils,
  Transporte: Car,
  Vivienda: House,
  Servicios: Zap,
  Salud: HeartPulse,
  Entretenimiento: Clapperboard,
  Viajes: Plane,
  Educación: GraduationCap,
  Vestimenta: Shirt,
  "Otro gasto": Receipt,
};

/** Icono solo para las categorías de Finsy (globales); las del usuario usan su inicial. */
export function categoryIcon(category: Category): LucideIcon | null {
  return category.user_id === null && Object.hasOwn(ICONS, category.name) ? ICONS[category.name] : null;
}
