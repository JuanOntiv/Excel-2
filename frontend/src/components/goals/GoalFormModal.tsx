
import { useRef, useState } from "react";
import type { FormEvent } from "react";
import { useWallets } from "../../hooks/useWallets";
import { useCategories } from "../../hooks/useCategories";
import type { Goal, GoalType } from "../../types";
import type { GoalPayload } from "../../api/goals";
import { sanitizeAmountInput } from "../../utils/numberInput";
import { Button } from "../ui/Button";
import { DateField } from "../ui/DateField";
import { dateError } from "../ui/dateError";
import { Dialog } from "../ui/Dialog";
import { Field } from "../ui/Field";
import { Select } from "../ui/Select";
import { fieldClass } from "../ui/fieldClass";

interface Props {
  goal: Goal | null;
  onClose: () => void;
  onSubmit: (payload: GoalPayload) => Promise<void>;
}

const GOAL_TYPE_OPTIONS: { value: GoalType; label: string }[] = [
  { value: "income", label: "Meta de ingresos (juntar al menos $X)" },
  { value: "expense_limit", label: "Límite de gasto (gastar máximo $X)" },
  { value: "savings", label: "Ahorro neto (ingresos − gastos ≥ $X)" },
];

export function GoalFormModal({ goal, onClose, onSubmit }: Props) {
  const [name, setName] = useState(goal?.name ?? "");
  const [description, setDescription] = useState(goal?.description ?? "");
  const [goalType, setGoalType] = useState<GoalType>(goal?.goal_type ?? "income");
  const [targetAmount, setTargetAmount] = useState(goal?.target_amount?.toString() ?? "");
  const [startDate, setStartDate] = useState(goal?.start_date.slice(0, 10) ?? "");
  const [endDate, setEndDate] = useState(goal?.end_date.slice(0, 10) ?? "");
  const [startUnreadable, setStartUnreadable] = useState(false);
  const [endUnreadable, setEndUnreadable] = useState(false);
  const [dateErrors, setDateErrors] = useState<{ start?: string; end?: string }>({});
  const startRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLInputElement>(null);
  const [walletId, setWalletId] = useState(goal?.wallet_id ?? "");
  const [categoryId, setCategoryId] = useState(goal?.category_id ?? "");

  const { wallets } = useWallets();
  // Se conserva la categoría de la meta aunque ahora esté oculta.
  const categories = useCategories(true).categories.filter((c) => !c.is_hidden || c.id === goal?.category_id);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (!startDate || !endDate) {
      setDateErrors({
        start: startDate ? undefined : dateError(startUnreadable),
        end: endDate ? undefined : dateError(endUnreadable),
      });
      (startDate ? endRef : startRef).current?.focus();
      return;
    }

    if (endDate < startDate) {
      setError("La fecha de fin debe ser igual o posterior a la de inicio.");
      return;
    }

    const amount = Number(targetAmount);
    if (!(amount > 0)) {
      setError("Escribe un monto mayor que cero.");
      return;
    }

    setIsSubmitting(true);
    try {
      await onSubmit({
        name,
        // "" borra la que había; sin ella no se envía nada.
        description: description || (goal?.description ? "" : undefined),
        goal_type: goalType,
        target_amount: amount,
        start_date: startDate,
        end_date: endDate,
        wallet_id: walletId || null,
        category_id: categoryId || null,
      });
      onClose();
    } catch {
      setError("No se pudo guardar la meta.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Dialog title={goal ? "Editar meta" : "Nueva meta"} onClose={onClose}>
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <Field label="Nombre">
          {(props) => <input {...props} required maxLength={150} value={name} onChange={(e) => setName(e.target.value)} className={fieldClass} />}
        </Field>
        <Field label="Descripción (opcional)">
          {(props) => <input {...props} maxLength={150} value={description} onChange={(e) => setDescription(e.target.value)} className={fieldClass} />}
        </Field>
        <Field label="Tipo de meta">
          {(props) => (
            <Select
              {...props}
              value={goalType}
              onChange={(value) => setGoalType(value as GoalType)}
              options={GOAL_TYPE_OPTIONS}
            />
          )}
        </Field>
        <Field label="Monto objetivo">
          {(props) => (
            <input
              {...props}
              required
              type="number"
              step="0.01"
              min="0"
              inputMode="decimal"
              value={targetAmount}
              onChange={(e) => setTargetAmount(sanitizeAmountInput(e.target.value))}
              className={fieldClass}
            />
          )}
        </Field>
        <div className="grid grid-cols-1 gap-4 min-[26rem]:grid-cols-2">
          <Field label="Desde" error={dateErrors.start}>
            {(props) => (
              <DateField {...props} ref={startRef} required value={startDate} onUnreadableChange={setStartUnreadable}
                onChange={(value) => { setStartDate(value); setDateErrors((prev) => ({ ...prev, start: undefined })); }} />
            )}
          </Field>
          <Field label="Hasta" error={dateErrors.end}>
            {(props) => (
              <DateField {...props} ref={endRef} required value={endDate} onUnreadableChange={setEndUnreadable}
                onChange={(value) => { setEndDate(value); setDateErrors((prev) => ({ ...prev, end: undefined })); }} />
            )}
          </Field>
        </div>
        <Field label="Cartera (opcional)">
          {(props) => (
            <Select
              {...props}
              value={walletId}
              missingLabel="Cartera no disponible"
              onChange={setWalletId}
              options={[{ value: "", label: "Todos los movimientos" }, ...wallets.map((w) => ({ value: w.id, label: w.name }))]}
            />
          )}
        </Field>
        <Field label="Categoría (opcional)">
          {(props) => (
            <Select
              {...props}
              value={categoryId}
              missingLabel="Categoría no disponible"
              onChange={setCategoryId}
              options={[{ value: "", label: "Todas las categorías" }, ...categories.map((c) => ({ value: c.id, label: c.name }))]}
            />
          )}
        </Field>

        {error && <p role="alert" className="text-sm font-semibold text-danger">{error}</p>}

        <div className="mt-1 grid grid-cols-2 gap-3">
          <Button variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button type="submit" disabled={isSubmitting}>{isSubmitting ? "Guardando..." : "Guardar"}</Button>
        </div>
      </form>
    </Dialog>
  );
}
