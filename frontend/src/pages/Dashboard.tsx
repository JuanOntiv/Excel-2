import type { ReactNode } from "react";
import { Plus } from "lucide-react";
import { GoalCard } from "../components/home/GoalCard";
import { LatestMovements } from "../components/home/LatestMovements";
import { MonthRhythm } from "../components/home/MonthRhythm";
import { MonthStatCard } from "../components/home/MonthStatCard";
import { SpendableCard } from "../components/home/SpendableCard";
import { TopCategories } from "../components/home/TopCategories";
import { UpcomingCard } from "../components/home/UpcomingCard";
import { ThemeToggle } from "../components/common/ThemeToggle";
import { NotificationBell } from "../components/notifications/NotificationBell";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { EmptyState } from "../components/ui/EmptyState";
import { ErrorState } from "../components/ui/ErrorState";
import { useNewMovement } from "../context/NewMovementContextValue";
import { useMonthOverview } from "../hooks/useMonthOverview";
import type { MonthOverview } from "../hooks/useMonthOverview";
import { useCategoriesStore } from "../store/categoriesStore";
import { useGoalsStore } from "../store/goalsStore";
import { nearestGoal } from "../store/monthSelectors";
import { formatCurrencyShort, formatDateOnly, todayKey } from "../utils/date";

// El DOM va en el orden de móvil; desde tableta cada tarjeta se ubica por área.
// Las clases van escritas completas para que Tailwind las encuentre.
const GRID =
  "grid grid-cols-2 gap-3 md:gap-4 " +
  "md:[grid-template-areas:'hero_hero'_'income_expense'_'rhythm_rhythm'_'categories_categories'_'latest_latest'_'goal_upcoming'] " +
  "min-[68.75rem]:grid-cols-12 " +
  "min-[68.75rem]:[grid-template-areas:'hero_hero_hero_hero_hero_hero_income_income_income_expense_expense_expense'_'rhythm_rhythm_rhythm_rhythm_rhythm_rhythm_rhythm_categories_categories_categories_categories_categories'_'latest_latest_latest_latest_latest_latest_goal_goal_goal_upcoming_upcoming_upcoming']";

// Cuenta sin movimientos: la bienvenida ocupa el lugar de las gráficas.
const EMPTY_GRID =
  "grid grid-cols-2 gap-3 md:gap-4 " +
  "md:[grid-template-areas:'hero_hero'_'income_expense'_'welcome_welcome'_'goal_upcoming'] " +
  "min-[68.75rem]:grid-cols-12 " +
  "min-[68.75rem]:[grid-template-areas:'hero_hero_hero_hero_hero_hero_income_income_income_expense_expense_expense'_'welcome_welcome_welcome_welcome_welcome_welcome_goal_goal_goal_upcoming_upcoming_upcoming']";

/** Tarjeta que depende de otro store: hasta que cargue no dice que está vacía. */
function Loaded({
  status,
  error,
  onRetry,
  className,
  children,
}: {
  status: string;
  error: string | null;
  onRetry: () => void;
  className: string;
  children: ReactNode;
}) {
  if (status === "ready") return <>{children}</>;
  if (status === "error") {
    return (
      <Card className={className}>
        <ErrorState message={error ?? "No se pudieron cargar los datos."} onRetry={onRetry} />
      </Card>
    );
  }
  return <div role="status" aria-label="Cargando" className={`min-h-48 animate-pulse rounded-card bg-card ${className}`} />;
}

function incomeCaption(data: MonthOverview): ReactNode {
  const [first, second] = data.topIncome.map((t) => `${t.name} ${formatCurrencyShort(t.amount)}`);
  if (!first) return "Nada ha entrado este mes";
  // En móvil la tarjeta es media pantalla: solo cabe el más alto.
  return second ? <>{first}<span className="max-md:hidden"> y {second}</span></> : first;
}

function expenseCaption(weeks: MonthOverview["weeks"]): string {
  const top = weeks.reduce((a, b) => (b.total > a.total ? b : a));
  return top.total > 0 ? `La semana del ${parseInt(top.label, 10)} fue la más cara` : "Nada ha salido este mes";
}

function Cards({ data }: { data: MonthOverview }) {
  const { openCreate } = useNewMovement();
  const categories = useCategoriesStore((s) => s.items);
  const categoriesStatus = useCategoriesStore((s) => s.status);
  const categoriesError = useCategoriesStore((s) => s.error);
  const goals = useGoalsStore((s) => s.items);
  const goalsStatus = useGoalsStore((s) => s.status);
  const goalsError = useGoalsStore((s) => s.error);
  const day = Number(data.today.slice(8));

  return (
    <div className={data.hasTransactions ? GRID : EMPTY_GRID}>
      <SpendableCard
        spendable={data.spendable}
        hasPayments={data.payments.length > 0}
        className="col-span-2 md:[grid-area:hero]"
      />
      <MonthStatCard
        title="Entró"
        amount={data.income}
        caption={incomeCaption(data)}
        bars={data.topIncome.map((t) => t.amount)}
        barClass="bg-ink dark:bg-lime"
        className="md:[grid-area:income]"
      />
      <MonthStatCard
        title="Salió"
        amount={data.expenses}
        caption={expenseCaption(data.weeks)}
        // Solo las semanas que ya empezaron.
        bars={data.weeks.slice(0, Math.ceil(day / 7)).map((w) => w.total)}
        barClass="bg-wine dark:bg-[#d5d8da]"
        className="md:[grid-area:expense]"
      />
      <UpcomingCard payments={data.payments} today={data.today} className="col-span-2 md:col-span-1 md:[grid-area:upcoming]" />
      {data.hasTransactions ? (
        <>
          <LatestMovements
            transactions={data.recent}
            categories={categories}
            today={data.today}
            className="col-span-2 md:[grid-area:latest]"
          />
          <MonthRhythm days={data.days} className="col-span-2 md:[grid-area:rhythm]" />
        </>
      ) : (
        <Card className="col-span-2 flex items-center justify-center md:[grid-area:welcome]">
          <EmptyState
            title="Anota tu primer movimiento"
            text="Con él empezamos a calcular cuánto puedes gastar."
            action={<Button onClick={() => openCreate()}>Nuevo movimiento</Button>}
          />
        </Card>
      )}
      <Loaded
        status={goalsStatus}
        error={goalsError}
        onRetry={() => useGoalsStore.getState().refresh()}
        className="col-span-2 md:col-span-1 md:[grid-area:goal]"
      >
        <GoalCard goal={nearestGoal(goals)} className="col-span-2 md:col-span-1 md:[grid-area:goal]" />
      </Loaded>
      {data.hasTransactions && (
        <Loaded
          status={categoriesStatus}
          error={categoriesError}
          onRetry={() => useCategoriesStore.getState().refresh()}
          className="col-span-2 md:[grid-area:categories]"
        >
          <TopCategories totals={data.categories} categories={categories} className="col-span-2 md:[grid-area:categories]" />
        </Loaded>
      )}
    </div>
  );
}

function headerDate(today: string): string {
  const text = formatDateOnly(today, { weekday: "long", day: "numeric", month: "long" }).replace(",", "");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export default function Dashboard() {
  const { status, error, retry, data } = useMonthOverview();
  const { openCreate } = useNewMovement();

  return (
    <div className="flex flex-col gap-3 text-ink md:gap-4">
      <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
        <div className="min-w-0">
          <h1 className="text-[2.0625rem] leading-[1.05] font-extrabold tracking-[-0.05em] md:text-[clamp(2.375rem,4.4vw,3.75rem)] md:tracking-[-0.045em]">
            Tu dinero, a tu ritmo
          </h1>
          <p className="mt-2 text-muted">{headerDate(data?.today ?? todayKey())}</p>
        </div>
        {/* En móvil, el «+» de la barra y la campana del encabezado hacen este papel. */}
        <div className="hidden items-center gap-2 md:flex">
          <Button icon={<Plus size={18} strokeWidth={2.6} />} onClick={() => openCreate()}>
            Nuevo movimiento
          </Button>
          <ThemeToggle look="plain" />
          <NotificationBell align="right" />
        </div>
      </header>

      {data ? (
        <Cards data={data} />
      ) : status === "error" ? (
        <Card>
          <ErrorState message={error ?? "No se pudieron cargar tus datos."} onRetry={retry} />
        </Card>
      ) : (
        <div role="status" aria-label="Cargando tu resumen" className="grid animate-pulse grid-cols-2 gap-3 md:gap-4">
          <div className="col-span-2 h-75 rounded-card bg-card" />
          <div className="h-36 rounded-card bg-card md:h-56" />
          <div className="h-36 rounded-card bg-card md:h-56" />
          <div className="col-span-2 h-64 rounded-card bg-card" />
        </div>
      )}
    </div>
  );
}
