import { Link } from "react-router-dom";
import { formatCurrencyShort } from "../../utils/date";
import { Card } from "../ui/Card";
import { BigFigure } from "./BigFigure";
import type { GoalProgress } from "../../types";

interface GoalCardProps {
  goal: GoalProgress | null;
  className?: string;
}

function remainingText(goal: GoalProgress): string {
  if (goal.goal_type === "expense_limit") {
    return goal.remaining < 0
      ? `Te pasaste por ${formatCurrencyShort(-goal.remaining)}`
      : `Te quedan ${formatCurrencyShort(goal.remaining)}`;
  }
  return goal.remaining > 0 ? `Te faltan ${formatCurrencyShort(goal.remaining)}` : "Ya llegaste a tu meta";
}

export function GoalCard({ goal, className = "" }: GoalCardProps) {
  if (!goal) {
    return (
      <Card tone="lime" className={`flex flex-col gap-2 ${className}`}>
        <h2 className="text-[1.3125rem] leading-tight font-bold">Ponle nombre a tu ahorro</h2>
        <p className="text-sm">Crea una meta y ve cuánto te falta.</p>
        <Link to="/goals" className="mt-auto flex min-h-11 items-center font-semibold underline underline-offset-3">
          Crear una meta
        </Link>
      </Card>
    );
  }

  const percent = Math.max(0, Math.round(goal.percentage));
  return (
    <Card tone="lime" className={`flex flex-col ${className}`}>
      <h2 className="text-[1.3125rem] leading-tight font-bold">
        {/* Área de toque de 44 px; el margen negativo conserva el espacio de una línea. */}
        <Link to="/goals" className="-my-[9px] flex min-h-11 w-fit items-center underline-offset-3 hover:underline">{goal.name}</Link>
      </h2>
      <p className="mt-1 text-sm">{remainingText(goal)}</p>
      <div className="mt-auto pt-6">
        <div className="mb-3">
          <BigFigure text={`${percent}%`} max="3.875rem" />
        </div>
        <div aria-hidden="true" className="h-3 overflow-hidden rounded-full bg-[#94b622]">
          <div className="h-full rounded-full bg-on-accent" style={{ width: `${Math.min(100, percent)}%` }} />
        </div>
        <p className="mt-2 text-sm">
          {formatCurrencyShort(goal.current_amount)} de {formatCurrencyShort(goal.target_amount)}
        </p>
      </div>
    </Card>
  );
}
