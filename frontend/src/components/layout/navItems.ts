import { ArrowLeftRight, Home, Repeat, ShieldCheck, Tag, Target, Wallet } from "lucide-react";
import type { LucideIcon } from "lucide-react";

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
}

/** Secciones de la barra inferior de móvil, en orden. El botón «+» va en medio. */
export const MOBILE_NAV_ITEMS: NavItem[] = [
  { to: "/dashboard", label: "Inicio", icon: Home },
  { to: "/movements", label: "Movimientos", icon: ArrowLeftRight },
  { to: "/wallets", label: "Carteras", icon: Wallet },
  { to: "/goals", label: "Metas", icon: Target },
];

export const NAV_ITEMS: NavItem[] = [
  ...MOBILE_NAV_ITEMS,
  { to: "/recurring", label: "Recurrentes", icon: Repeat },
  { to: "/categories", label: "Categorías", icon: Tag },
];

export const ADMIN_ITEM: NavItem = { to: "/admin", label: "Administración", icon: ShieldCheck };

/** En móvil, estas rutas son pestañas dentro de Movimientos. */
export const MOVEMENTS_PATHS = ["/movements", "/recurring", "/categories"];
