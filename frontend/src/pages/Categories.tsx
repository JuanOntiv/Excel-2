import { useRef, useState } from "react";
import { Eye, EyeOff, Pencil, Plus, Tag, Trash2 } from "lucide-react";
import { CategoryFormModal } from "../components/categories/CategoryFormModal";
import { CategoryMark } from "../components/categories/CategoryMark";
import { IconDialog } from "../components/categories/IconDialog";
import { ColorPickerButton } from "../components/common/ColorPickerButton";
import { MovementsTabs } from "../components/layout/MovementsTabs";
import { NotificationBell } from "../components/notifications/NotificationBell";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { EmptyState } from "../components/ui/EmptyState";
import { ErrorState } from "../components/ui/ErrorState";
import { PageHeader } from "../components/ui/PageHeader";
import { Skeleton } from "../components/ui/Skeleton";
import { useConfirm } from "../context/ConfirmContextValue";
import { useNewMovement } from "../context/NewMovementContextValue";
import { useToast } from "../context/ToastContextValue";
import { useCategories } from "../hooks/useCategories";
import { useCategoriesStore } from "../store/categoriesStore";
import { categoryColor } from "../utils/categoryColor";
import type { Category, CategoryType } from "../types";

const TYPE_LABELS: Record<CategoryType, string> = {
  income: "Entró",
  expense: "Salió",
  both: "Ambos",
};

const ACTION = "inline-flex h-11 w-11 items-center justify-center rounded-control text-muted hover:bg-chip hover:text-ink";

export default function Categories() {
  const { toast } = useToast();
  const confirm = useConfirm();
  const { openCreate } = useNewMovement();
  // La cache trae también las ocultas: la casilla solo filtra en cliente.
  const { categories, error } = useCategories(true);
  const status = useCategoriesStore((s) => s.status);
  const [showHidden, setShowHidden] = useState(false);
  // null: cerrado. { category: null }: nueva.
  const [form, setForm] = useState<{ category: Category | null } | null>(null);
  // Las de Finsy no se editan: su icono se elige en una ventana aparte.
  const [iconFor, setIconFor] = useState<Category | null>(null);
  // Espera por categoría para no guardar en cada paso al arrastrar el selector.
  const colorTimers = useRef<Record<string, number>>({});

  async function handleSubmit(name: string, type: CategoryType, color: string, icon: string | null) {
    const store = useCategoriesStore.getState();
    const editing = form?.category;
    if (editing) {
      await store.update(editing.id, { name, type });
      const changes = {
        ...(color !== categoryColor(editing.id, editing.color) && { color }),
        ...(icon !== (editing.icon ?? null) && { icon }),
      };
      if (Object.keys(changes).length > 0) await store.setPreference(editing.id, changes);
    } else {
      const created = await store.create(name, type);
      await store.setPreference(created.id, { color, ...(icon && { icon }) });
    }
    toast.success(editing ? "Categoría actualizada." : "Categoría creada.");
  }

  async function handleToggleHidden(c: Category) {
    try {
      await useCategoriesStore.getState().setPreference(c.id, { is_hidden: !c.is_hidden });
    } catch {
      toast.error("No se pudo cambiar la visibilidad de la categoría.");
    }
  }

  function handleColorChange(c: Category, color: string) {
    // El punto cambia al momento; el guardado espera.
    useCategoriesStore.setState((s) => ({
      items: s.items.map((x) => (x.id === c.id ? { ...x, color } : x)),
    }));
    window.clearTimeout(colorTimers.current[c.id]);
    colorTimers.current[c.id] = window.setTimeout(() => {
      useCategoriesStore
        .getState()
        .setPreference(c.id, { color })
        .catch(() => useCategoriesStore.getState().refresh());
    }, 400);
  }

  async function handleDelete(c: Category) {
    const ok = await confirm({
      message: `¿Eliminar "${c.name}"? Esta acción no se puede deshacer.`,
      confirmLabel: "Eliminar",
      tone: "danger",
    });
    if (!ok) return;
    try {
      await useCategoriesStore.getState().remove(c.id);
      toast.success("Categoría eliminada.");
    } catch {
      toast.error("No se pudo eliminar la categoría.");
    }
  }

  function group(title: string, own: boolean) {
    const items = categories
      .filter((c) => (c.user_id !== null) === own && (showHidden || !c.is_hidden))
      .sort((a, b) => a.name.localeCompare(b.name));

    return (
      <Card>
        <h2 className="mb-2 text-lg font-bold">{title}</h2>
        {items.length === 0 ? (
          <EmptyState title={own ? "Aún no tienes categorías propias" : "No hay categorías a la vista"} />
        ) : (
          <ul className="divide-y divide-line">
            {items.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
                <button
                  type="button"
                  aria-label={`Cambiar icono de ${c.name}`}
                  title="Cambiar icono"
                  onClick={() => (own ? setForm({ category: c }) : setIconFor(c))}
                  className="shrink-0 rounded-chip hover:opacity-85"
                >
                  <CategoryMark category={c} />
                </button>
                <div className="min-w-0 flex-1 basis-32">
                  <p className="font-semibold">{c.name}</p>
                  <span className="text-sm text-muted">
                    {TYPE_LABELS[c.type]}
                    {c.is_hidden && " · Oculta"}
                  </span>
                </div>
                <div className="ml-auto flex">
                  <ColorPickerButton
                    value={categoryColor(c.id, c.color)}
                    onChange={(color) => handleColorChange(c, color)}
                    title={`Cambiar color de ${c.name}`}
                  />
                  {own && (
                    <>
                      <button type="button" aria-label={`Editar ${c.name}`} title="Editar" onClick={() => setForm({ category: c })} className={ACTION}>
                        <Pencil size={18} aria-hidden="true" />
                      </button>
                      <button type="button" aria-label={`Eliminar ${c.name}`} title="Eliminar" onClick={() => handleDelete(c)} className={ACTION}>
                        <Trash2 size={18} aria-hidden="true" />
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    aria-label={`${c.is_hidden ? "Mostrar" : "Ocultar"} ${c.name}`}
                    title={c.is_hidden ? "Mostrar" : "Ocultar"}
                    onClick={() => handleToggleHidden(c)}
                    className={ACTION}
                  >
                    {c.is_hidden ? <Eye size={18} aria-hidden="true" /> : <EyeOff size={18} aria-hidden="true" />}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-3 text-ink md:gap-4">
      <MovementsTabs />
      <PageHeader
        title="Categorías"
        actions={
          <>
            <Button variant="secondary" icon={<Tag size={18} />} onClick={() => setForm({ category: null })}>
              Nueva categoría
            </Button>
            <Button className="max-md:hidden" icon={<Plus size={18} strokeWidth={2.6} />} onClick={() => openCreate()}>
              Nuevo movimiento
            </Button>
            {/* En móvil la campana ya está en el encabezado. */}
            <div className="hidden md:block">
              <NotificationBell align="right" />
            </div>
          </>
        }
      />

      <label className="flex min-h-11 items-center gap-2 self-start text-sm text-muted">
        <input type="checkbox" checked={showHidden} onChange={(e) => setShowHidden(e.target.checked)} className="h-5 w-5 accent-ink" />
        Mostrar ocultas
      </label>

      {status === "error" ? (
        <Card>
          <ErrorState message={error ?? "No se pudieron cargar las categorías."} onRetry={() => useCategoriesStore.getState().refresh()} />
        </Card>
      ) : status !== "ready" && categories.length === 0 ? (
        <Skeleton label="Cargando categorías" className="h-64 rounded-card" />
      ) : (
        <div className="grid grid-cols-1 items-start gap-3 md:gap-4 xl:grid-cols-2">
          {group("Tuyas", true)}
          {group("De Finsy", false)}
        </div>
      )}

      {form && <CategoryFormModal category={form.category} onClose={() => setForm(null)} onSubmit={handleSubmit} />}
      {iconFor && <IconDialog category={iconFor} onClose={() => setIconFor(null)} />}
    </div>
  );
}
