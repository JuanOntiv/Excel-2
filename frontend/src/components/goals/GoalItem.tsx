import { useState } from "react";
import { Ban, Pencil, Trash2 } from "lucide-react";
import { BigFigure } from "../home/BigFigure";
import { money } from "../movements/summary";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { ProgressBar } from "../ui/ProgressBar";
import { goalView } from "./goalView";
import { formatDateOnly, todayKey } from "../../utils/date";
import type { GoalProgress, GoalType } from "../../types";

const TYPE_LABELS: Record<GoalType, string> = {
  income: "Meta de ingresos",
  expense_limit: "Límite de gasto",
  savings: "Ahorro neto",
};

interface GoalItemProps {
  goal: GoalProgress;
  /** Cartera y categoría a las que se limita, ya con nombre. */
  scope: string;
  /** La que termina antes. */
  featured?: boolean;
  onEdit: () => void;
  onDelete: () => void;
  onCancel: () => void;
  onClose: () => void;
}

export function GoalItem({ goal, scope, featured, onEdit, onDelete, onCancel, onClose }: GoalItemProps) {
  // «Dejarla abierta» no cambia nada en el servidor: solo calla el aviso en esta visita.
  const [keptOpen, setKeptOpen] = useState(false);
  const view = goalView(goal);
  const quiet = featured ? "text-on-accent/80" : "text-muted";
  const action = `inline-flex min-h-11 min-w-11 items-center justify-center rounded-control ${
    featured ? "hover:bg-black/10" : "text-muted hover:bg-chip"
  }`;
  const sameYear = goal.end_date.slice(0, 4) === todayKey().slice(0, 4);
  const deadline = formatDateOnly(goal.end_date, { day: "numeric", month: "long", year: sameYear ? undefined : "numeric" });

  return (
    <Card as="article" tone={featured ? "lime" : "plain"} className="flex flex-col gap-3">
      <div>
        <h2 className="text-lg font-bold">{goal.name}</h2>
        {goal.description && <p className={`text-sm ${quiet}`}>{goal.description}</p>}
        <p className={`text-sm ${quiet}`}>
          {TYPE_LABELS[goal.goal_type]}
          {scope && ` · ${scope}`}
        </p>
      </div>

      <div>
        <BigFigure text={money(goal.current_amount)} max="2.125rem" />
        <p className={`mt-1 flex flex-wrap justify-between gap-x-3 text-sm ${quiet}`}>
          <span>de {money(goal.target_amount)}</span>
          <span>{Math.max(0, Math.round(goal.percentage))}%</span>
        </p>
      </div>

      <ProgressBar value={goal.percentage} label={`Avance de ${goal.name}`} tone={view.barTone} onLime={featured} />

      <div>
        <p className="font-semibold">{view.caption}</p>
        <p className={`text-sm ${quiet}`}>Hasta el {deadline}</p>
      </div>

      {goal.can_close && !keptOpen && (
        <div role="status" className="rounded-chip border border-line bg-card p-3 text-sm text-ink">
          <p className="mb-3">
            {goal.goal_type === "expense_limit" ? "Pasaste el límite." : "Llegaste al objetivo."} Puedes cerrar la meta o
            dejarla abierta hasta que termine.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button onClick={onClose}>Cerrar meta</Button>
            <Button variant="secondary" onClick={() => setKeptOpen(true)}>Dejarla abierta</Button>
          </div>
        </div>
      )}

      <div className="mt-auto flex justify-end gap-1">
        <button type="button" aria-label={`Editar ${goal.name}`} title="Editar" onClick={onEdit} className={action}>
          <Pencil size={18} aria-hidden="true" />
        </button>
        {goal.status === "active" && (
          <button type="button" aria-label={`Cancelar ${goal.name}`} title="Cancelar meta" onClick={onCancel} className={action}>
            <Ban size={18} aria-hidden="true" />
          </button>
        )}
        <button type="button" aria-label={`Eliminar ${goal.name}`} title="Eliminar" onClick={onDelete} className={action}>
          <Trash2 size={18} aria-hidden="true" />
        </button>
      </div>
    </Card>
  );
}
