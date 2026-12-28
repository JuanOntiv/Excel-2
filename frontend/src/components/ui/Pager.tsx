import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "./Button";

interface Props {
  label: string;
  /** Página actual, desde 0. */
  page: number;
  totalPages: number;
  onChange: (page: number) => void;
  /** Sobre una tarjeta de color: el texto hereda el de la tarjeta. */
  onColor?: boolean;
}

/** Anterior / siguiente. Con una sola página no se muestra. */
export function Pager({ label, page, totalPages, onChange, onColor = false }: Props) {
  if (totalPages <= 1) return null;

  return (
    <nav aria-label={label} className="mt-2 flex items-center justify-center gap-3">
      <Button variant="secondary" aria-label="Página anterior" disabled={page === 0} onClick={() => onChange(page - 1)}>
        <ChevronLeft size={18} aria-hidden="true" />
      </Button>
      <span className={`text-sm ${onColor ? "" : "text-muted"}`}>{page + 1} de {totalPages}</span>
      <Button variant="secondary" aria-label="Página siguiente" disabled={page === totalPages - 1} onClick={() => onChange(page + 1)}>
        <ChevronRight size={18} aria-hidden="true" />
      </Button>
    </nav>
  );
}
