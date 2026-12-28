import { useState } from "react";
import type { FormEvent } from "react";
import { ColorPicker } from "../common/ColorPicker";
import { Button } from "../ui/Button";
import { Dialog } from "../ui/Dialog";
import { useCategoriesStore } from "../../store/categoriesStore";
import { categoryColor } from "../../utils/categoryColor";
import type { Category } from "../../types";
import { IconPicker } from "./IconPicker";

/** Icono y color de una categoría de Finsy: solo cambian para quien los elige. */
export function IconDialog({ category, onClose }: { category: Category; onClose: () => void }) {
  const [icon, setIcon] = useState(category.icon ?? null);
  const original = categoryColor(category);
  const [color, setColor] = useState(original);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      await useCategoriesStore.getState().setPreference(category.id, { icon, ...(color !== original && { color }) });
      onClose();
    } catch {
      setError("No se pudieron guardar los cambios.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Dialog title={`Icono y color de ${category.name}`} onClose={onClose}>
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <IconPicker category={{ ...category, color }} value={icon} onChange={setIcon} />
        <fieldset className="flex flex-col items-center gap-2">
          <legend className="mb-2 text-sm font-semibold text-ink">Color</legend>
          <ColorPicker value={color} onChange={setColor} />
        </fieldset>
        {error && <p role="alert" className="text-sm font-semibold text-danger">{error}</p>}
        <div className="grid grid-cols-2 gap-3">
          <Button variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button type="submit" disabled={isSubmitting}>{isSubmitting ? "Guardando..." : "Guardar"}</Button>
        </div>
      </form>
    </Dialog>
  );
}
