import { useState } from "react";
import type { FormEvent } from "react";
import type { Wallet } from "../../types";
import { Button } from "../ui/Button";
import { Dialog } from "../ui/Dialog";
import { Field } from "../ui/Field";
import { fieldClass } from "../ui/fieldClass";

interface Props {
  wallet: Wallet | null;
  onClose: () => void;
  onSubmit: (payload: { name: string; description?: string }) => Promise<void>;
}

export function WalletFormModal({ wallet, onClose, onSubmit }: Props) {
  const [name, setName] = useState(wallet?.name ?? "");
  const [description, setDescription] = useState(wallet?.description ?? "");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      await onSubmit({
        name,
        // "" borra la que había; sin ella no se envía nada.
        description: description || (wallet?.description ? "" : undefined),
      });
      onClose();
    } catch {
      setError("No se pudo guardar la cartera.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Dialog title={wallet ? "Editar cartera" : "Nueva cartera"} onClose={onClose}>
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <Field label="Nombre">
          {(props) => <input {...props} required value={name} onChange={(e) => setName(e.target.value)} className={fieldClass} />}
        </Field>
        <Field label="Descripción (opcional)">
          {(props) => <input {...props} value={description} onChange={(e) => setDescription(e.target.value)} className={fieldClass} />}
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
