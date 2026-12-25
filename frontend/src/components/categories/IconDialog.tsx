import { useState } from "react";
import type { FormEvent } from "react";
import { Button } from "../ui/Button";
import { Dialog } from "../ui/Dialog";
import { useCategoriesStore } from "../../store/categoriesStore";
import type { Category } from "../../types";
import { IconPicker } from "./IconPicker";

/** Icono de una categoría de Finsy: solo cambia para quien lo elige. */
export function IconDialog({ category, onClose }: { category: Category; onClose: () => void }) {
  const [icon, setIcon] = useState(category.icon ?? null);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      await useCategoriesStore.getState().setPreference(category.id, { icon });
      onClose();
    } catch {
      setError("No se pudo guardar el icono.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Dialog title={`Icono de ${category.name}`} onClose={onClose}>
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <IconPicker category={category} value={icon} onChange={setIcon} />
        {error && <p role="alert" className="text-sm font-semibold text-danger">{error}</p>}
        <div className="grid grid-cols-2 gap-3">
          <Button variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button type="submit" disabled={isSubmitting}>{isSubmitting ? "Guardando..." : "Guardar"}</Button>
        </div>
      </form>
    </Dialog>
  );
}
