import { AlertCircle } from "lucide-react";
import { Button } from "./Button";

interface ErrorStateProps {
  message: string;
  onRetry: () => void;
}

export function ErrorState({ message, onRetry }: ErrorStateProps) {
  return (
    <div role="alert" className="flex min-w-0 flex-col items-center gap-3 py-6 text-center wrap-anywhere">
      {/* Ficha con fondo propio: el rojo se lee igual dentro de una tarjeta de color. */}
      <p className="flex items-center gap-2 rounded-chip bg-card px-3 py-2 text-sm font-semibold text-danger">
        <AlertCircle size={18} aria-hidden="true" className="shrink-0" />
        {message}
      </p>
      <Button variant="secondary" onClick={onRetry}>Reintentar</Button>
    </div>
  );
}
