import { useRef, useState } from "react";
import type { FormEvent } from "react";
import type { Category, Transaction, TransactionType, Wallet } from "../../types";
import { todayKey } from "../../utils/date";
import { amountErrorMessage, parseAmountInput, sanitizeAmountInput } from "../../utils/numberInput";
import { Button } from "../ui/Button";
import { Dialog } from "../ui/Dialog";
import { Field } from "../ui/Field";
import { fieldClass } from "../ui/fieldClass";
import { Segmented } from "../ui/Segmented";

interface Props {
  initialType: TransactionType;
  categories: Category[];
  wallets: Wallet[];
  /** Cartera desde la que se abrió: pre-llena el campo al crear. null = "General". */
  defaultWalletId: string | null;
  transaction: Transaction | null;
  onClose: () => void;
  onSubmit: (payload: {
    name: string;
    description?: string;
    amount: number;
    date: string;
    category_id: string;
    wallet_id: string | null;
    type: TransactionType;
  }) => Promise<void>;
}

const TYPE_OPTIONS: { value: TransactionType; label: string }[] = [
  { value: "expense", label: "Salió" },
  { value: "income", label: "Entró" },
];

export function TransactionFormModal({ initialType, categories, wallets, defaultWalletId, transaction, onClose, onSubmit }: Props) {
  const [type, setType] = useState<TransactionType>(transaction?.type ?? initialType);
  const [name, setName] = useState(transaction?.name ?? "");
  const [description, setDescription] = useState(transaction?.description ?? "");
  const [amount, setAmount] = useState(transaction?.amount?.toString() ?? "");
  const [date, setDate] = useState(transaction?.date ? transaction.date.slice(0, 10) : todayKey());
  const [selectedCategoryId, setCategoryId] = useState(transaction?.category_id ?? "");
  // Al editar manda la cartera real de la transacción; al crear, la del contexto.
  const [walletId, setWalletId] = useState(transaction ? transaction.wallet_id ?? "" : defaultWalletId ?? "");
  const [errors, setErrors] = useState<{ amount?: string; category?: string; save?: string }>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  // El estado tarda un render; la referencia frena un segundo envío inmediato.
  const submitting = useRef(false);
  const amountRef = useRef<HTMLInputElement>(null);

  const options = categories.filter(
    (c) => (c.type === type || c.type === "both") && (!c.is_hidden || c.id === transaction?.category_id)
  );
  const isOwnCategory = !!transaction && selectedCategoryId === transaction.category_id;
  const isListed = options.some((c) => c.id === selectedCategoryId);
  // Sin categorías todavía no se sabe si falta: se conserva la del movimiento.
  const isLoadingOwn = isOwnCategory && categories.length === 0;
  // Borrada: el backend la rechaza (las ocultas sí las acepta), así que hay que elegir otra.
  const isGone = isOwnCategory && !isListed && categories.length > 0;
  // Derivada: al cambiar de tipo nunca se envía una categoría del otro.
  const categoryId = isListed || isLoadingOwn ? selectedCategoryId : isGone ? "" : options[0]?.id ?? "";
  // La cartera General contiene todo y no se asigna a mano.
  const assignableWallets = wallets.filter((w) => !w.is_default);
  // Solo una lista del servidor (siempre trae General) permite descartar una cartera
  // que ya no está; tras una carga fallida la lista puede estar incompleta.
  const hasServerList = wallets.some((w) => w.is_default);
  const selectedWalletId = hasServerList && !assignableWallets.some((w) => w.id === walletId) ? "" : walletId;

  function close() {
    // Mientras guarda no se cierra: si falla, los datos deben seguir aquí.
    if (!submitting.current) onClose();
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (submitting.current) return;

    const parsedAmount = parseAmountInput(amount);
    if (isNaN(parsedAmount) || parsedAmount <= 0) {
      setErrors({ amount: amountErrorMessage(amount) });
      amountRef.current?.focus();
      return;
    }
    if (!categoryId) {
      setErrors({ category: "Selecciona una categoría." });
      return;
    }

    setErrors({});
    submitting.current = true;
    setIsSubmitting(true);
    try {
      // wallet_id va como null explícito (no undefined) a propósito: el backend
      // usa exclude_unset, así que undefined significaría "no lo toques" y no se
      // podría sacar un movimiento de su cartera al editarlo.
      await onSubmit({
        name,
        // Al editar, "" borra la anterior; omitirla la dejaría como estaba.
        description: description || (transaction?.description ? "" : undefined),
        amount: parsedAmount,
        date,
        category_id: categoryId,
        wallet_id: selectedWalletId || null,
        type,
      });
      onClose();
    } catch {
      setErrors({ save: "No se pudo guardar el movimiento." });
    } finally {
      submitting.current = false;
      setIsSubmitting(false);
    }
  }

  return (
    <Dialog title={transaction ? "Editar movimiento" : "Nuevo movimiento"} onClose={close}>
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <Segmented label="Tipo" value={type} options={TYPE_OPTIONS} onChange={setType} disabled={!!transaction} />

        <Field label="Monto" error={errors.amount}>
          {(props) => (
            <div className="relative">
              <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-muted">$</span>
              <input {...props} ref={amountRef} type="text" inputMode="decimal" required value={amount}
                onChange={(e) => setAmount(sanitizeAmountInput(e.target.value))} className={`${fieldClass} pl-7`} />
            </div>
          )}
        </Field>

        <Field label="Concepto">
          {(props) => <input {...props} required value={name} onChange={(e) => setName(e.target.value)} className={fieldClass} />}
        </Field>

        <Field label="Categoría"
          error={isGone ? "La categoría de este movimiento ya no existe. Elige otra." : errors.category}>
          {(props) => (
            <select {...props} required value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className={fieldClass}>
              {isLoadingOwn && <option value={categoryId}>Cargando categorías...</option>}
              {isGone && options.length > 0 && <option value="">Elige una categoría</option>}
              {!isLoadingOwn && options.length === 0 && <option value="">Sin categorías disponibles</option>}
              {options.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          )}
        </Field>

        <Field label="Fecha">
          {(props) => <input {...props} type="date" required value={date} onChange={(e) => setDate(e.target.value)} className={fieldClass} />}
        </Field>

        <Field label="Cartera">
          {(props) => (
            <select {...props} value={selectedWalletId} onChange={(e) => setWalletId(e.target.value)} className={fieldClass}>
              <option value="">General (sin cartera específica)</option>
              {assignableWallets.map((w) => (
                <option key={w.id} value={w.id}>{w.name}</option>
              ))}
            </select>
          )}
        </Field>

        <Field label="Descripción (opcional)">
          {(props) => <input {...props} value={description} onChange={(e) => setDescription(e.target.value)} className={fieldClass} />}
        </Field>

        {errors.save && <p role="alert" className="text-sm font-semibold text-danger">{errors.save}</p>}

        <div className="mt-2 flex gap-3">
          <Button variant="secondary" onClick={close} disabled={isSubmitting} className="flex-1">Cancelar</Button>
          <Button type="submit" disabled={isSubmitting} className="flex-1">
            {isSubmitting ? "Guardando..." : "Guardar"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
