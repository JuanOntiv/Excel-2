import { useRef, useState } from "react";
import type { FormEvent } from "react";
import { useCategories } from "../../hooks/useCategories";
import type { WalletRule, WalletRuleType, TransactionType } from "../../types";
import type { WalletRulePayload } from "../../api/walletRules";
import { sanitizeAmountInput, parseAmountInput } from "../../utils/numberInput";
import { Button } from "../ui/Button";
import { DateField } from "../ui/DateField";
import { dateError } from "../ui/dateError";
import { Dialog } from "../ui/Dialog";
import { Field } from "../ui/Field";
import { Select } from "../ui/Select";
import { fieldClass } from "../ui/fieldClass";

interface Props {
  rule: WalletRule | null;
  onClose: () => void;
  onSubmit: (payload: Omit<WalletRulePayload, "wallet_id">) => Promise<void>;
}

const ruleTypeLabels: Record<WalletRuleType, string> = {
  Category: "Categoría",
  TransactionType: "Entró o salió",
  Keyword: "Concepto",
  DateRange: "Fechas",
  AmountRange: "Monto",
};

export function WalletRuleFormModal({ rule, onClose, onSubmit }: Props) {
  const { categories: allCategories } = useCategories(true);
  // Las ocultas no se ofrecen, salvo la que la regla ya usa.
  const categories = allCategories.filter((c) => !c.is_hidden || c.id === rule?.category_id);
  const [ruleType, setRuleType] = useState<WalletRuleType>(rule?.rule_type ?? "Category");
  const [selectedCategoryId, setCategoryId] = useState(rule?.category_id ?? "");
  const [transactionType, setTransactionType] = useState<TransactionType>(rule?.transaction_type ?? "expense");
  const [keyword, setKeyword] = useState(rule?.keyword ?? "");
  const [dateFrom, setDateFrom] = useState(rule?.date_from?.slice(0, 10) ?? "");
  const [dateTo, setDateTo] = useState(rule?.date_to?.slice(0, 10) ?? "");
  const [fromUnreadable, setFromUnreadable] = useState(false);
  const [toUnreadable, setToUnreadable] = useState(false);
  const [dateErrors, setDateErrors] = useState<{ from?: string; to?: string }>({});
  const fromRef = useRef<HTMLInputElement>(null);
  const toRef = useRef<HTMLInputElement>(null);
  const [amountFrom, setAmountFrom] = useState(rule?.amount_from?.toString() ?? "");
  const [amountTo, setAmountTo] = useState(rule?.amount_to?.toString() ?? "");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const categoryId = selectedCategoryId || categories[0]?.id || "";

  function changeRuleType(next: WalletRuleType) {
    setRuleType(next);
    // Los campos de fecha vuelven a empezar: sin texto a medias ni avisos.
    setFromUnreadable(false);
    setToUnreadable(false);
    setDateErrors({});
    setError(null);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const payload: Omit<WalletRulePayload, "wallet_id"> = { rule_type: ruleType };

    if (ruleType === "Category") {
      if (!categoryId) return setError("Selecciona una categoría.");
      payload.category_id = categoryId;
    } else if (ruleType === "TransactionType") {
      payload.transaction_type = transactionType;
    } else if (ruleType === "Keyword") {
      if (!keyword.trim()) return setError("Escribe lo que dice el concepto.");
      payload.keyword = keyword.trim();
    } else if (ruleType === "DateRange") {
      if (!dateFrom || !dateTo) {
        setDateErrors({
          from: dateFrom ? undefined : dateError(fromUnreadable),
          to: dateTo ? undefined : dateError(toUnreadable),
        });
        (dateFrom ? toRef : fromRef).current?.focus();
        return;
      }
      payload.date_from = dateFrom;
      payload.date_to = dateTo;
    } else if (ruleType === "AmountRange") {
      const from = parseAmountInput(amountFrom);
      const to = parseAmountInput(amountTo);
      if (isNaN(from) || isNaN(to)) return setError("Completa ambos montos.");
      payload.amount_from = from;
      payload.amount_to = to;
    }

    setIsSubmitting(true);
    try {
      await onSubmit(payload);
      onClose();
    } catch {
      setError("No se pudo guardar la regla.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Dialog title={rule ? "Editar regla" : "Nueva regla"} onClose={onClose}>
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <Field label="Tipo de regla">
          {(props) => (
            <Select
              {...props}
              value={ruleType}
              onChange={(value) => changeRuleType(value as WalletRuleType)}
              disabled={!!rule}
              options={Object.entries(ruleTypeLabels).map(([value, label]) => ({ value, label }))}
            />
          )}
        </Field>

        {ruleType === "Category" && (
          <Field label="Categoría">
            {(props) => (
              <Select
                {...props}
                value={categoryId}
                missingLabel="Categoría no disponible"
                onChange={setCategoryId}
                options={categories.map((c) => ({ value: c.id, label: c.name }))}
              />
            )}
          </Field>
        )}

        {ruleType === "TransactionType" && (
          <Field label="Tipo">
            {(props) => (
              <Select
                {...props}
                value={transactionType}
                onChange={(value) => setTransactionType(value as TransactionType)}
                options={[
                  { value: "income", label: "Entró" },
                  { value: "expense", label: "Salió" },
                ]}
              />
            )}
          </Field>
        )}

        {ruleType === "Keyword" && (
          <Field label="El concepto dice">
            {(props) => <input {...props} value={keyword} onChange={(e) => setKeyword(e.target.value)} placeholder="ej. Netflix" className={fieldClass} />}
          </Field>
        )}

        {ruleType === "DateRange" && (
          <div className="grid grid-cols-1 gap-3 min-[26rem]:grid-cols-2">
            <Field label="Desde" error={dateErrors.from}>
              {(props) => (
                <DateField {...props} ref={fromRef} required value={dateFrom} onUnreadableChange={setFromUnreadable}
                  onChange={(value) => { setDateFrom(value); setDateErrors((prev) => ({ ...prev, from: undefined })); }} />
              )}
            </Field>
            <Field label="Hasta" error={dateErrors.to}>
              {(props) => (
                <DateField {...props} ref={toRef} required value={dateTo} onUnreadableChange={setToUnreadable}
                  onChange={(value) => { setDateTo(value); setDateErrors((prev) => ({ ...prev, to: undefined })); }} />
              )}
            </Field>
          </div>
        )}

        {ruleType === "AmountRange" && (
          <div className="grid grid-cols-2 gap-3">
            <Field label="Monto mínimo">
              {(props) => <input {...props} type="number" step="0.01" min="0" inputMode="decimal" value={amountFrom} onChange={(e) => setAmountFrom(sanitizeAmountInput(e.target.value))} className={fieldClass} />}
            </Field>
            <Field label="Monto máximo">
              {(props) => <input {...props} type="number" step="0.01" min="0" inputMode="decimal" value={amountTo} onChange={(e) => setAmountTo(sanitizeAmountInput(e.target.value))} className={fieldClass} />}
            </Field>
          </div>
        )}

        {error && <p role="alert" className="text-sm font-semibold text-danger">{error}</p>}

        <div className="mt-1 grid grid-cols-2 gap-3">
          <Button variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button type="submit" disabled={isSubmitting}>{isSubmitting ? "Guardando..." : "Guardar"}</Button>
        </div>
      </form>
    </Dialog>
  );
}
