import { useState } from "react";
import type { FormEvent } from "react";
import { ColorPicker } from "../common/ColorPicker";
import { IconPicker } from "./IconPicker";
import { Button } from "../ui/Button";
import { Dialog } from "../ui/Dialog";
import { Field } from "../ui/Field";
import { Select } from "../ui/Select";
import { fieldClass } from "../ui/fieldClass";
import { categoryColor, fallbackCategoryColor } from "../../utils/categoryColor";
import type { Category, CategoryType } from "../../types";

interface Props {
  category: Category | null;
  onClose: () => void;
  onSubmit: (name: string, type: CategoryType, color: string, icon: string | null) => Promise<void>;
}

export function CategoryFormModal({ category, onClose, onSubmit }: Props) {
  const [name, setName] = useState(category?.name ?? "");
  const [type, setType] = useState<CategoryType>(category?.type ?? "expense");
  const [color, setColor] = useState(category ? categoryColor(category) : fallbackCategoryColor("new-category"));
  const [icon, setIcon] = useState(category?.icon ?? null);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      await onSubmit(name, type, color, icon);
      onClose();
    } catch {
      setError("No se pudo guardar la categoría.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Dialog title={category ? "Editar categoría" : "Nueva categoría"} onClose={onClose}>
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <Field label="Nombre">
          {(props) => <input {...props} required value={name} onChange={(e) => setName(e.target.value)} className={fieldClass} />}
        </Field>
        <Field label="Tipo">
          {(props) => (
            <Select
              {...props}
              value={type}
              onChange={(value) => setType(value as CategoryType)}
              options={[
                { value: "expense", label: "Salió" },
                { value: "income", label: "Entró" },
                { value: "both", label: "Ambos" },
              ]}
            />
          )}
        </Field>
        <IconPicker
          category={{ id: category?.id ?? "new-category", name, user_id: category ? category.user_id : "", color, icon }}
          value={icon}
          onChange={setIcon}
        />
        {/* Dentro de la ventana el selector va a la vista: un panel flotante quedaría fuera del foco. */}
        <fieldset className="flex flex-col items-center gap-2">
          <legend className="mb-2 text-sm font-semibold text-ink">Color</legend>
          <ColorPicker value={color} onChange={setColor} />
        </fieldset>

        {error && <p role="alert" className="text-sm font-semibold text-danger">{error}</p>}

        <div className="mt-1 grid grid-cols-2 gap-3">
          <Button variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button type="submit" disabled={isSubmitting}>{isSubmitting ? "Guardando..." : "Guardar"}</Button>
        </div>
      </form>
    </Dialog>
  );
}
