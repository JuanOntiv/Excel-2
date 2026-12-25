import { useState, useEffect, useCallback } from "react";
import { Plus, Pencil, Trash2 } from "lucide-react";
import { listWalletRules, createWalletRule, updateWalletRule, deleteWalletRule } from "../../api/walletRules";
import type { WalletRulePayload } from "../../api/walletRules";
import { useCategories } from "../../hooks/useCategories";
import { useTransactionsStore } from "../../store/transactionsStore";
import { WalletRuleFormModal } from "./WalletRuleFormModal";
import { describeRule } from "./describeRule";
import { useConfirm } from "../../context/ConfirmContextValue";
import { useToast } from "../../context/ToastContextValue";
import type { Wallet, WalletRule } from "../../types";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { ErrorState } from "../ui/ErrorState";
import { Skeleton } from "../ui/Skeleton";

const iconButton =
  "inline-flex min-h-11 min-w-11 items-center justify-center rounded-control text-muted hover:bg-chip";

export function WalletRulesPanel({ wallet }: { wallet: Wallet }) {
  const { toast } = useToast();
  const confirm = useConfirm();
  // Con ocultas: una regla antigua debe seguir nombrando su categoría.
  const { categories } = useCategories(true);
  const [rules, setRules] = useState<WalletRule[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<WalletRule | null>(null);

  const load = useCallback(
    () =>
      listWalletRules(wallet.id).then(
        (data) => {
          setRules(data);
          setStatus("ready");
        },
        () => setStatus("error"),
      ),
    [wallet.id],
  );

  useEffect(() => {
    load();
  }, [load]);

  function openModal(rule: WalletRule | null) {
    setEditing(rule);
    setModalOpen(true);
  }

  // Crear/editar/borrar una regla hace que el backend REESCRIBA las
  // asignaciones de TODAS las transacciones del usuario (ver
  // recalculate_assignments_for_rule / remove_assignments_for_rule), así que
  // los wallet_ids que tenemos en memoria quedan obsoletos. Sin este refresh,
  // el detalle mostraría el conjunto equivocado de movimientos, en silencio,
  // hasta recargar la página.
  async function reloadAfterRuleChange() {
    await Promise.all([load(), useTransactionsStore.getState().refresh()]);
  }

  // El modal es agnostico a la cartera: entrega el payload SIN wallet_id.
  // Al editar no se cambia de cartera, por eso el update no lo toca.
  async function handleSubmit(payload: Omit<WalletRulePayload, "wallet_id">) {
    if (editing) {
      await updateWalletRule(editing.id, payload);
    } else {
      await createWalletRule({ ...payload, wallet_id: wallet.id });
    }
    await reloadAfterRuleChange();
    toast.success(editing ? "Regla actualizada." : "Regla creada.");
  }

  async function handleDelete(rule: WalletRule) {
    const ok = await confirm({ message: "¿Eliminar esta regla?", confirmLabel: "Eliminar", tone: "danger" });
    if (!ok) return;
    try {
      await deleteWalletRule(rule.id);
      await reloadAfterRuleChange();
      toast.success("Regla eliminada.");
    } catch {
      toast.error("No se pudo eliminar la regla.");
    }
  }

  return (
    <Card>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-[1.3125rem] leading-tight font-bold">Reglas</h2>
        <Button variant="secondary" icon={<Plus size={18} />} onClick={() => openModal(null)}>
          Nueva regla
        </Button>
      </div>

      {status === "loading" ? (
        <Skeleton label="Cargando reglas" className="h-12" />
      ) : status === "error" ? (
        <ErrorState
          message="No se pudieron cargar las reglas."
          onRetry={() => {
            setStatus("loading");
            load();
          }}
        />
      ) : rules.length === 0 ? (
        <div>
          <p className="font-semibold">Aún no hay reglas</p>
          <p className="text-sm text-muted">Con una regla, los movimientos llegan solos a esta cartera.</p>
        </div>
      ) : (
        <ul className="divide-y divide-line">
          {rules.map((rule) => {
            const sentence = describeRule(rule, categories);
            return (
              <li key={rule.id} className="flex items-center justify-between gap-2 py-1.5">
                <p className="min-w-0 wrap-anywhere">{sentence}</p>
                <div className="flex shrink-0">
                  <button type="button" aria-label={`Editar regla: ${sentence}`} onClick={() => openModal(rule)} className={`${iconButton} hover:text-ink`}>
                    <Pencil size={18} aria-hidden="true" />
                  </button>
                  <button type="button" aria-label={`Eliminar regla: ${sentence}`} onClick={() => handleDelete(rule)} className={`${iconButton} hover:text-danger`}>
                    <Trash2 size={18} aria-hidden="true" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {modalOpen && (
        <WalletRuleFormModal rule={editing} onClose={() => setModalOpen(false)} onSubmit={handleSubmit} />
      )}
    </Card>
  );
}
