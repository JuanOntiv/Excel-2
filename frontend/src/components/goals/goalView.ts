import { toCents, money } from "../movements/summary";
import type { GoalProgress, GoalStatus } from "../../types";

export interface GoalView {
  state: "progress" | "reached" | "exceeded" | "closed";
  caption: string;
  barTone: "lime" | "ink" | "wine";
}

const CLOSED_LABELS: Record<Exclude<GoalStatus, "active">, string> = {
  achieved: "Cumplida",
  failed: "No cumplida",
  cancelled: "Cancelada",
};

// Solo describe lo que calculó el servidor. is_on_track no se usa: para ahorro e
// ingreso es falso hasta llegar al objetivo, y eso no es ir mal.
export function goalView(goal: GoalProgress): GoalView {
  const limit = goal.goal_type === "expense_limit";
  const barTone = limit ? "wine" : "ink";
  const remaining = toCents(goal.remaining);

  if (goal.status !== "active") return { state: "closed", caption: CLOSED_LABELS[goal.status], barTone };
  if (limit) {
    return remaining < 0
      ? { state: "exceeded", caption: `Te pasaste por ${money(-remaining)}`, barTone }
      : { state: "progress", caption: `Te quedan ${money(remaining)}`, barTone };
  }
  return remaining > 0
    ? { state: "progress", caption: `Te faltan ${money(remaining)}`, barTone }
    : { state: "reached", caption: "Ya llegaste a tu meta", barTone };
}
