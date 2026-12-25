import { useEffect, useRef, useState } from "react";
import { Download } from "lucide-react";
import { Button } from "../ui/Button";

type Format = "csv" | "xlsx";

export function ExportMenu({ onExport }: { onExport: (format: Format) => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function handleClickOutside(e: MouseEvent) {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      setOpen(false);
      ref.current?.querySelector("button")?.focus();
    }
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  async function choose(format: Format) {
    setOpen(false);
    setBusy(true);
    try {
      await onExport(format);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div ref={ref} className="relative">
      <Button
        variant="secondary"
        icon={<Download size={18} />}
        aria-label={busy ? "Descargando..." : "Descargar"}
        aria-expanded={open}
        disabled={busy}
        onClick={() => setOpen((o) => !o)}
      >
        <span className="hidden sm:inline">{busy ? "Descargando..." : "Descargar"}</span>
      </Button>
      {/* Siempre montado: un lector de pantalla solo anuncia cambios en regiones que ya existen. */}
      <span role="status" className="sr-only">{busy ? "Descargando..." : ""}</span>
      {open && (
        // En móvil el botón queda a la izquierda de la fila: el panel abre hacia la derecha.
        <div className="absolute left-0 z-20 mt-2 flex w-40 flex-col rounded-control border border-line bg-card p-1 shadow-xl md:right-0 md:left-auto">
          <Button variant="ghost" onClick={() => choose("csv")}>CSV</Button>
          <Button variant="ghost" onClick={() => choose("xlsx")}>Excel</Button>
        </div>
      )}
    </div>
  );
}
