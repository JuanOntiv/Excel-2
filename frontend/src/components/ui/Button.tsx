import type { ButtonHTMLAttributes, ReactNode } from "react";

type Variant = "primary" | "secondary" | "danger" | "ghost";

const VARIANTS: Record<Variant, string> = {
  primary: "bg-hero text-white dark:bg-lime dark:text-on-accent",
  secondary: "bg-chip text-ink",
  danger: "bg-danger text-white dark:text-on-accent",
  ghost: "text-ink hover:bg-chip",
};

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  icon?: ReactNode;
}

// type="button" por defecto: para enviar un formulario hay que pedir type="submit".
export function Button({ variant = "primary", icon, type = "button", className = "", children, ...props }: ButtonProps) {
  return (
    <button
      type={type}
      className={`inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-control px-4 py-2 font-semibold transition-opacity hover:opacity-90 disabled:opacity-50 ${VARIANTS[variant]} ${className}`}
      {...props}
    >
      {icon && <span aria-hidden="true" className="shrink-0">{icon}</span>}
      {children}
    </button>
  );
}
