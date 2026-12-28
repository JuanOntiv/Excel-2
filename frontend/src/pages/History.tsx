import { useState, useEffect, useCallback } from "react";
import {
  PlusCircle,
  Pencil,
  Trash2,
  LogIn,
  LogOut,
  Eye,
  Plus,
  SlidersHorizontal,
  X,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { listLogs } from "../api/logs";
import { ThemeToggle } from "../components/common/ThemeToggle";
import { NotificationBell } from "../components/notifications/NotificationBell";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { DateField } from "../components/ui/DateField";
import { Dialog } from "../components/ui/Dialog";
import { EmptyState } from "../components/ui/EmptyState";
import { ErrorState } from "../components/ui/ErrorState";
import { Field } from "../components/ui/Field";
import { Select } from "../components/ui/Select";
import { fieldClass } from "../components/ui/fieldClass";
import { PageHeader } from "../components/ui/PageHeader";
import { Skeleton } from "../components/ui/Skeleton";
import { useNewMovement } from "../context/NewMovementContextValue";
import { useIsMobile } from "../hooks/useIsMobile";
import { formatDateKey, formatDayLabel, todayKey } from "../utils/date";
import type { ActivityLog, LogAction, LogLevel } from "../types";

// Carga TODOS los logs de una vez (como las transacciones) para poder
// filtrar/paginar en el cliente en vez de "cargar más" incremental.
const FETCH_LIMIT = 2000;
const PAGE_SIZE = 15;

const ACTION_LABELS: Record<LogAction, string> = {
  CREATE: "Creaste",
  UPDATE: "Editaste",
  DELETE: "Eliminaste",
  READ: "Consultaste",
  LOGIN: "Iniciaste sesión",
  LOGOUT: "Cerraste sesión",
};

const ACTION_ICONS: Record<LogAction, typeof PlusCircle> = {
  CREATE: PlusCircle,
  UPDATE: Pencil,
  DELETE: Trash2,
  READ: Eye,
  LOGIN: LogIn,
  LOGOUT: LogOut,
};

const TABLE_LABELS: Record<string, string> = {
  transactions: "un movimiento",
  wallets: "una cartera",
  categories: "una categoría",
  wallet_rules: "una regla de cartera",
  goals: "una meta",
  recurring_transactions: "un recurrente",
  users: "tu cuenta",
};

const LEVEL_LABELS: Record<LogLevel, string> = {
  INFO: "Información",
  WARNING: "Advertencia",
  ERROR: "Error",
  SECURITY: "Seguridad",
};

const LEVEL_COLORS: Record<LogLevel, string> = {
  INFO: "bg-chip text-muted",
  WARNING: "bg-gold text-on-accent",
  ERROR: "bg-chip text-danger",
  SECURITY: "bg-chip text-danger",
};

const ACTION_FILTERS: { value: LogAction | ""; label: string }[] = [
  { value: "", label: "Todas" },
  { value: "CREATE", label: "Creaciones" },
  { value: "UPDATE", label: "Ediciones" },
  { value: "DELETE", label: "Eliminaciones" },
  { value: "READ", label: "Consultas" },
  { value: "LOGIN", label: "Inicios de sesión" },
  { value: "LOGOUT", label: "Cierres de sesión" },
];

const LEVEL_FILTERS: { value: LogLevel | ""; label: string }[] = [
  { value: "", label: "Todos" },
  { value: "INFO", label: "Información" },
  { value: "WARNING", label: "Advertencia" },
  { value: "ERROR", label: "Error" },
  { value: "SECURITY", label: "Seguridad" },
];

function subjectLabel(log: ActivityLog): string {
  if (!log.table) return "—";
  return TABLE_LABELS[log.table] ?? log.table;
}

function describe(log: ActivityLog): string {
  const verb = ACTION_LABELS[log.action] ?? log.action;
  if (log.action === "LOGIN" || log.action === "LOGOUT" || !log.table) return verb;
  if (log.detail) return `${verb} "${log.detail}"`;
  return `${verb} ${subjectLabel(log)}`;
}

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString("es-MX", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

interface LogFiltersState {
  search: string;
  action: LogAction | "";
  level: LogLevel | "";
  dateFrom: string;
  dateTo: string;
}

const EMPTY_FILTERS: LogFiltersState = { search: "", action: "", level: "", dateFrom: "", dateTo: "" };

function applyFilters(logs: ActivityLog[], f: LogFiltersState): ActivityLog[] {
  const search = f.search.trim().toLowerCase();
  return logs.filter((log) => {
    if (f.action && log.action !== f.action) return false;
    if (f.level && log.level !== f.level) return false;
    if (search) {
      const haystack = `${describe(log)} ${log.detail ?? ""}`.toLowerCase();
      if (!haystack.includes(search)) return false;
    }
    const d = log.created_at.slice(0, 10); // YYYY-MM-DD
    if (f.dateFrom && d < f.dateFrom) return false;
    if (f.dateTo && d > f.dateTo) return false;
    return true;
  });
}

// Día local de la actividad, el mismo que muestra su hora.
function dayOf(log: ActivityLog): string {
  return formatDateKey(new Date(log.created_at));
}

function groupByDay(logs: ActivityLog[]): [string, ActivityLog[]][] {
  const days = new Map<string, ActivityLog[]>();
  for (const log of logs) {
    const day = dayOf(log);
    days.set(day, [...(days.get(day) ?? []), log]);
  }
  return [...days];
}

const PAGE_BUTTON = "inline-flex h-11 w-11 items-center justify-center rounded-control bg-card dark:bg-chip disabled:opacity-40";

export default function History() {
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [filters, setFilters] = useState<LogFiltersState>(EMPTY_FILTERS);
  const [page, setPage] = useState(0);
  const [pageInput, setPageInput] = useState("1");
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  const [loadFailed, setLoadFailed] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  // Un texto mal escrito ya vale "": solo al montar de nuevo los campos de fecha se borra.
  const [clears, setClears] = useState(0);
  // Fechas mal escritas: no filtran nada, pero también hay que poder limpiarlas.
  const [unreadable, setUnreadable] = useState({ from: false, to: false });
  const isMobile = useIsMobile();
  const { openCreate } = useNewMovement();

  const load = useCallback(
    () =>
      listLogs({ skip: 0, limit: FETCH_LIMIT })
        .then(
          (data) => {
            setLogs(data);
            setLoadFailed(false);
          },
          () => setLoadFailed(true),
        )
        .finally(() => setIsLoading(false)),
    [],
  );

  useEffect(() => {
    load();
  }, [load]);

  function set(patch: Partial<LogFiltersState>) {
    setFilters((prev) => ({ ...prev, ...patch }));
  }

  function toggleExpanded(id: string) {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const filtered = applyFilters(logs, filters);
  const activeCount = Object.values(filters).filter(Boolean).length;
  const active = activeCount > 0;

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages - 1);
  const pageItems = filtered.slice(currentPage * PAGE_SIZE, currentPage * PAGE_SIZE + PAGE_SIZE);

  const [previousResults, setPreviousResults] = useState({ filters, count: logs.length });
  if (previousResults.filters !== filters || previousResults.count !== logs.length) {
    setPreviousResults({ filters, count: logs.length });
    setPage(0);
  }

  const [previousPage, setPreviousPage] = useState(currentPage);
  if (previousPage !== currentPage) {
    setPreviousPage(currentPage);
    setPageInput(String(currentPage + 1));
  }

  function handlePageInputChange(value: string) {
    setPageInput(value);
    if (value.trim() === "") return;
    const n = parseInt(value, 10);
    if (Number.isNaN(n)) return;
    setPage(Math.min(Math.max(n, 1), totalPages) - 1);
  }

  function handlePageInputBlur() {
    const n = parseInt(pageInput, 10);
    if (Number.isNaN(n)) setPageInput(String(currentPage + 1));
  }

  function row(log: ActivityLog) {
    const Icon = ACTION_ICONS[log.action] ?? Eye;
    const isExpanded = expandedIds.has(log.id);
    return (
      <li key={log.id}>
        <button
          type="button"
          onClick={() => toggleExpanded(log.id)}
          aria-expanded={isExpanded}
          className="flex min-h-11 w-full items-center gap-3 rounded-chip py-3 text-left hover:bg-chip"
        >
          <span aria-hidden="true" className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-chip bg-chip ${log.action === "DELETE" ? "text-danger" : "text-ink"}`}>
            <Icon size={16} />
          </span>
          <span className="min-w-0 flex-1 text-sm font-semibold">{describe(log)}</span>
          <span className="whitespace-nowrap text-xs text-muted">
            {new Date(log.created_at).toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" })}
          </span>
          <ChevronRight size={16} aria-hidden="true" className={`shrink-0 text-muted transition-transform ${isExpanded ? "rotate-90" : ""}`} />
        </button>

        {isExpanded && (
          <dl className="grid grid-cols-2 gap-x-6 gap-y-3 pb-4 text-sm sm:grid-cols-4 sm:pl-12">
            <div>
              <dt className="mb-1 text-xs text-muted">Nivel</dt>
              <dd>
                <span className={`inline-flex rounded-chip px-2 py-0.5 text-xs font-semibold ${LEVEL_COLORS[log.level]}`}>
                  {LEVEL_LABELS[log.level] ?? log.level}
                </span>
              </dd>
            </div>
            <div>
              <dt className="mb-1 text-xs text-muted">Sección</dt>
              <dd>{subjectLabel(log)}</dd>
            </div>
            <div className="col-span-2">
              <dt className="mb-1 text-xs text-muted">Fecha completa</dt>
              <dd>{formatDateTime(log.created_at)}</dd>
            </div>
            <div className="col-span-2 sm:col-span-4">
              <dt className="mb-1 text-xs text-muted">Detalle</dt>
              <dd>{log.detail || "Sin detalle adicional."}</dd>
            </div>
          </dl>
        )}
      </li>
    );
  }

  function results() {
    if (isLoading) return <Skeleton label="Cargando historial" className="h-64 rounded-card" />;
    if (loadFailed) {
      return (
        <Card>
          <ErrorState message="No se pudo cargar el historial." onRetry={() => { setIsLoading(true); load(); }} />
        </Card>
      );
    }
    if (filtered.length === 0) {
      return (
        <Card>
          <EmptyState title={logs.length === 0 ? "Sin actividad registrada todavía" : "Ningún registro coincide con los filtros"} />
        </Card>
      );
    }
    const today = todayKey();
    return (
      <>
        {groupByDay(pageItems).map(([day, items]) => (
          <Card key={day}>
            <h2 className="mb-1 text-lg font-bold">{formatDayLabel(day, today)}</h2>
            <ul className="divide-y divide-line">{items.map(row)}</ul>
          </Card>
        ))}

        {totalPages > 1 && (
          <nav aria-label="Páginas" className="flex items-center justify-center gap-2 text-sm text-muted">
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              disabled={currentPage === 0}
              aria-label="Página anterior"
              className={PAGE_BUTTON}
            >
              <ChevronLeft size={18} aria-hidden="true" />
            </button>
            <input
              type="number"
              min={1}
              max={totalPages}
              value={pageInput}
              onChange={(e) => handlePageInputChange(e.target.value)}
              onBlur={handlePageInputBlur}
              aria-label="Número de página"
              className={`${fieldClass} max-w-20 text-center`}
            />
            <span>de {totalPages}</span>
            <button
              type="button"
              onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
              disabled={currentPage === totalPages - 1}
              aria-label="Página siguiente"
              className={PAGE_BUTTON}
            >
              <ChevronRight size={18} aria-hidden="true" />
            </button>
          </nav>
        )}
      </>
    );
  }

  const fields = (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
      <Field label="Buscar">
        {(props) => (
          <input {...props} value={filters.search} onChange={(e) => set({ search: e.target.value })} placeholder="Acción o detalle..." className={fieldClass} />
        )}
      </Field>
      <Field label="Acción">
        {(props) => (
          <Select
            {...props}
            value={filters.action}
            onChange={(action) => set({ action: action as LogAction | "" })}
            options={ACTION_FILTERS}
          />
        )}
      </Field>
      <Field label="Nivel">
        {(props) => (
          <Select
            {...props}
            value={filters.level}
            onChange={(level) => set({ level: level as LogLevel | "" })}
            options={LEVEL_FILTERS}
          />
        )}
      </Field>
      <Field key={`from-${clears}`} label="Desde">
        {(props) => <DateField {...props} value={filters.dateFrom} onChange={(dateFrom) => set({ dateFrom })} onUnreadableChange={(from) => setUnreadable((prev) => ({ ...prev, from }))} />}
      </Field>
      <Field key={`to-${clears}`} label="Hasta">
        {(props) => <DateField {...props} value={filters.dateTo} onChange={(dateTo) => set({ dateTo })} onUnreadableChange={(to) => setUnreadable((prev) => ({ ...prev, to }))} />}
      </Field>
    </div>
  );
  const shown = <p role="status" className="text-xs text-muted">Mostrando {filtered.length} de {logs.length}</p>;
  const clear = (
    <Button variant="ghost" icon={<X size={18} />} onClick={() => { setFilters(EMPTY_FILTERS); setClears(clears + 1); setUnreadable({ from: false, to: false }); }}>Limpiar</Button>
  );

  return (
    <div className="flex flex-col gap-3 text-ink md:gap-4">
      <PageHeader
        title="Historial"
        subtitle="Los cambios que has hecho en tu cuenta: movimientos, carteras, categorías, metas y más."
        actions={
          <>
            <Button className="max-md:hidden" icon={<Plus size={18} strokeWidth={2.6} />} onClick={() => openCreate()}>
              Nuevo movimiento
            </Button>
            {/* En móvil el tema y la campana ya están en el encabezado. */}
            <div className="hidden items-center gap-2 md:flex">
              <ThemeToggle look="plain" />
              <NotificationBell align="right" />
            </div>
          </>
        }
      />

      {isMobile ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button variant="surface" icon={<SlidersHorizontal size={18} />} onClick={() => setFiltersOpen(true)}>
            {active ? `Filtros (${activeCount})` : "Filtros"}
          </Button>
          {active && shown}
          {filtersOpen && (
            <Dialog title="Filtros" onClose={() => { setFiltersOpen(false); setUnreadable({ from: false, to: false }); }}>
              {fields}
              <div className="mt-5 flex flex-col gap-2">
                <Button onClick={() => { setFiltersOpen(false); setUnreadable({ from: false, to: false }); }}>
                  Ver {filtered.length} {filtered.length === 1 ? "resultado" : "resultados"}
                </Button>
                {(active || unreadable.from || unreadable.to) && clear}
              </div>
            </Dialog>
          )}
        </div>
      ) : (
        <Card>
          {fields}
          {(active || unreadable.from || unreadable.to) && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              {shown}
              {clear}
            </div>
          )}
        </Card>
      )}

      {results()}
    </div>
  );
}
