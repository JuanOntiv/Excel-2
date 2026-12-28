import type { ReactNode } from "react";

interface EmptyStateProps {
  title: string;
  text?: string;
  action?: ReactNode;
}

// Hereda el color de texto para servir también dentro de tarjetas de color.
export function EmptyState({ title, text, action }: EmptyStateProps) {
  return (
    <div className="flex min-w-0 flex-col items-center gap-2 py-6 text-center wrap-anywhere">
      <p className="text-lg font-bold">{title}</p>
      {text && <p className="text-sm opacity-80">{text}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
