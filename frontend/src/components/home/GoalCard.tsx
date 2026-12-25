import { Link } from "react-router-dom";
import { formatCurrencyShort } from "../../utils/date";
import { Card } from "../ui/Card";
import { goalView } from "../goals/goalView";
import { BigFigure } from "./BigFigure";
import type { GoalProgress } from "../../types";

interface GoalCardProps {
  goal: GoalProgress | null;
  className?: string;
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

  const view = goalView(goal);
  const percent = Math.max(0, Math.round(goal.percentage));
  return (
    <Card tone="lime" className={`flex flex-col ${className}`}>
      <h2 className="text-[1.3125rem] leading-tight font-bold">
        {/* El relleno da el área de toque de 44 px y el margen lo compensa, con una línea o con varias. */}
        <Link to="/goals" className="-my-2.5 block min-h-11 w-fit py-2.5 underline-offset-3 hover:underline">{goal.name}</Link>
      </h2>
      <p className="mt-1 text-sm">{view.caption}</p>
      <div className="mt-auto pt-6">
        <div className="mb-3">
          <BigFigure text={`${percent}%`} max="3.875rem" />
        </div>
        <div aria-hidden="true" className="h-3 overflow-hidden rounded-full bg-[#94b622]">
          <div className={`h-full rounded-full ${view.barTone === "wine" ? "bg-wine" : "bg-on-accent"}`} style={{ width: `${Math.min(100, percent)}%` }} />
        </div>
        <p className="mt-2 text-sm">
          {formatCurrencyShort(goal.current_amount)} de {formatCurrencyShort(goal.target_amount)}
        </p>
      </div>
    </Card>
  );
}
