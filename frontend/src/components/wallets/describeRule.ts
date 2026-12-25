import type { Category, WalletRule } from "../../types";
import { formatCurrency, formatDateOnly } from "../../utils/date";

const date = (value: string) => formatDateOnly(value, { day: "numeric", month: "short", year: "numeric" });

function condition(rule: WalletRule, categories: Category[]): string {
  switch (rule.rule_type) {
    case "Category": {
      const name = categories.find((c) => c.id === rule.category_id)?.name ?? "una que ya no existe";
      return `la categoría es ${name}`;
    }
    case "TransactionType":
      return `es dinero que ${rule.transaction_type === "income" ? "entró" : "salió"}`;
    case "Keyword":
      return `el concepto dice "${rule.keyword}"`;
    case "DateRange": {
      const { date_from: from, date_to: to } = rule;
      if (from && to) return `la fecha es del ${date(from)} al ${date(to)}`;
      return from ? `la fecha es desde el ${date(from)}` : `la fecha es hasta el ${date(to ?? "")}`;
    }
    case "AmountRange": {
      const { amount_from: from, amount_to: to } = rule;
      if (from != null && to != null) return `el monto está entre ${formatCurrency(from)} y ${formatCurrency(to)}`;
      return from != null ? `el monto es de al menos ${formatCurrency(from)}` : `el monto es de máximo ${formatCurrency(to ?? 0)}`;
    }
  }
}

/** La regla dicha como frase: «Si ..., va aquí». */
export function describeRule(rule: WalletRule, categories: Category[]): string {
  return `Si ${condition(rule, categories)}, va aquí`;
}
