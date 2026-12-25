import { useSearchParams } from "react-router-dom";
import { MovementsTabs } from "../components/layout/MovementsTabs";
import { TransactionsView } from "../components/transactions/TransactionsView";

export default function Movements() {
  const [params] = useSearchParams();
  const type = params.get("type") === "income" ? "income" : "expense";

  return (
    <div className="flex flex-col gap-3 md:gap-4">
      <MovementsTabs />
      {/* key: cambiar de tipo reinicia filtros y formulario. */}
      <TransactionsView key={type} type={type} />
    </div>
  );
}
