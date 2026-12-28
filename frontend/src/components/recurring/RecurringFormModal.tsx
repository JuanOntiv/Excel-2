import { useRef, useState } from "react";
import type { FormEvent } from "react";
import { useCategories } from "../../hooks/useCategories";
import { Button } from "../ui/Button";
import { DateField } from "../ui/DateField";
import { dateError } from "../ui/dateError";
import { Dialog } from "../ui/Dialog";
import { Field } from "../ui/Field";
import { fieldClass } from "../ui/fieldClass";
import { Select } from "../ui/Select";
import { Segmented } from "../ui/Segmented";
import { FREQUENCY_LABELS } from "./frequencyLabels";
import { todayKey } from "../../utils/date";
import { amountErrorMessage, parseAmountInput, sanitizeAmountInput } from "../../utils/numberInput";
import type { RecurringFrequency, RecurringTransaction, TransactionType } from "../../types";

interface Props {
  recurring: RecurringTransaction | null;
  onClose: () => void;
  onSubmit: (payload: {
    name: string;
    description?: string;
    amount: number;
    type: TransactionType;
    frequency: RecurringFrequency;
    start_date: string;
    auto_execute: boolean;
    category_id: string;
  }) => Promise<void>;
}

const TYPE_OPTIONS: { value: TransactionType; label: string }[] = [
  { value: "expense", label: "Salió" },
  { value: "income", label: "Entró" },
];

export function RecurringFormModal({ recurring, onClose, onSubmit }: Props) {
  const [name, setName] = useState(recurring?.name ?? "");
  const [description, setDescription] = useState(recurring?.description ?? "");
  const [amount, setAmount] = useState(recurring?.amount?.toString() ?? "");
  const [type, setType] = useState<TransactionType>(recurring?.type ?? "expense");
  const [frequency, setFrequency] = useState<RecurringFrequency>(recurring?.frequency ?? "Monthly");
  const [startDate, setStartDate] = useState(recurring?.start_date.slice(0, 10) ?? todayKey());
  const [dateUnreadable, setDateUnreadable] = useState(false);
  const [startDateError, setStartDateError] = useState<string>();
  const startDateRef = useRef<HTMLInputElement>(null);
  const categoryRef = useRef<HTMLElement>(null);
  const [autoExecute, setAutoExecute] = useState(recurring?.auto_execute ?? true);
  const [selectedCategoryId, setCategoryId] = useState(recurring?.category_id ?? "");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isEditing = !!recurring;
  const allCategories = useCategories(true).categories;
  // Se conserva la categoría de la recurrencia aunque ahora esté oculta.
  const categories = allCategories.filter(
    (c) => (!c.is_hidden || c.id === recurring?.category_id) && (c.type === type || c.type === "both")
  );
  const isOwnCategory = !!recurring && selectedCategoryId === recurring.category_id;
  const isListed = categories.some((c) => c.id === selectedCategoryId);
  // Sin categorías todavía no se sabe si falta: se conserva la de la recurrencia.
  const isLoadingOwn = isOwnCategory && allCategories.length === 0;
  // Borrada: el backend la rechaza, así que hay que elegir otra.
  const isGone = isOwnCategory && !isListed && allCategories.length > 0;
  // Derivada: nunca se envía una categoría del otro tipo.
  const categoryId = isListed || isLoadingOwn ? selectedCategoryId : isGone ? "" : (categories[0]?.id ?? "");

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const parsedAmount = parseAmountInput(amount);
    if (!(parsedAmount > 0)) {
      setError(amountErrorMessage(amount));
      return;
    }

    if (!categoryId) {
      setError("Selecciona una categoría.");
      categoryRef.current?.focus();
      return;
    }

    if (!startDate) {
      setStartDateError(dateError(dateUnreadable));
      startDateRef.current?.focus();
      return;
    }

    setIsSubmitting(true);
    try {
      await onSubmit({
        name,
        // "" borra la que había; sin ella no se envía nada.
        description: description || (recurring?.description ? "" : undefined),
        amount: parsedAmount,
        type,
        frequency,
        start_date: startDate,
        auto_execute: autoExecute,
        category_id: categoryId,
      });
      onClose();
    } catch {
      setError("No se pudo guardar la recurrencia.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Dialog title={isEditing ? "Editar recurrencia" : "Nueva recurrencia"} onClose={onClose}>
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <Segmented label="Tipo" value={type} options={TYPE_OPTIONS} onChange={setType} disabled={isEditing} />
        <Field label="Monto">
          {(props) => (
            <input
              {...props}
              required
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(sanitizeAmountInput(e.target.value))}
              className={fieldClass}
            />
          )}
        </Field>
        <Field label="Concepto">
          {(props) => <input {...props} required value={name} onChange={(e) => setName(e.target.value)} className={fieldClass} />}
        </Field>
        <Field label="Categoría" error={isGone ? "La categoría de esta recurrencia ya no existe. Elige otra." : undefined}>
          {(props) => (
            <Select
              {...props}
              ref={categoryRef}
              required
              value={categoryId}
              onChange={setCategoryId}
              options={[
                ...(isLoadingOwn ? [{ value: categoryId, label: "Cargando categorías..." }] : []),
                ...(isGone && categories.length > 0 ? [{ value: "", label: "Elige una categoría" }] : []),
                ...(!isLoadingOwn && categories.length === 0 ? [{ value: "", label: "Sin categorías disponibles" }] : []),
                ...categories.map((c) => ({ value: c.id, label: c.name })),
              ]}
            />
          )}
        </Field>
        <div className="grid grid-cols-1 gap-4 min-[26rem]:grid-cols-2">
          <Field label="Frecuencia">
            {(props) => (
              <Select
                {...props}
                value={frequency}
                onChange={(value) => setFrequency(value as RecurringFrequency)}
                disabled={isEditing}
                options={Object.entries(FREQUENCY_LABELS).map(([value, label]) => ({ value, label }))}
              />
            )}
          </Field>
          <Field label="Fecha de inicio" error={startDateError}>
            {(props) => (
              <DateField {...props} ref={startDateRef} required disabled={isEditing} value={startDate} onUnreadableChange={setDateUnreadable}
                onChange={(value) => { setStartDate(value); setStartDateError(undefined); }} />
            )}
          </Field>
        </div>
        <Field label="Descripción (opcional)">
          {(props) => <input {...props} value={description} onChange={(e) => setDescription(e.target.value)} className={fieldClass} />}
        </Field>
        <label className="flex min-h-11 items-center gap-2 text-sm text-ink">
          <input type="checkbox" checked={autoExecute} onChange={(e) => setAutoExecute(e.target.checked)} className="h-5 w-5 shrink-0 accent-ink" />
          Registrarla sola al llegar la fecha
        </label>

        {error && <p role="alert" className="text-sm font-semibold text-danger">{error}</p>}

        <div className="mt-1 grid grid-cols-2 gap-3">
          <Button variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button type="submit" disabled={isSubmitting}>{isSubmitting ? "Guardando..." : "Guardar"}</Button>
        </div>
      </form>
    </Dialog>
  );
}
