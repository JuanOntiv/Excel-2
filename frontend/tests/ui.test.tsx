import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, test, vi } from "vitest";
import { Button } from "../src/components/ui/Button";
import { Card } from "../src/components/ui/Card";
import { Dialog } from "../src/components/ui/Dialog";
import { EmptyState } from "../src/components/ui/EmptyState";
import { ErrorState } from "../src/components/ui/ErrorState";
import { Field } from "../src/components/ui/Field";
import { PageHeader } from "../src/components/ui/PageHeader";
import { ProgressBar } from "../src/components/ui/ProgressBar";
import { Segmented } from "../src/components/ui/Segmented";
import { Skeleton } from "../src/components/ui/Skeleton";
import { ConfirmProvider } from "../src/context/ConfirmContext";
import { useConfirm } from "../src/context/ConfirmContextValue";
import { formatCurrencyShort } from "../src/utils/date";

test("formatCurrencyShort", () => {
  expect(formatCurrencyShort(8420)).toBe("$8,420");
  expect(formatCurrencyShort(8420.5)).toBe("$8,420.50");
  expect(formatCurrencyShort(-1234567.89)).toBe("-$1,234,567.89");
});

test("ProgressBar limita el valor", () => {
  render(<ProgressBar value={140} label="Avance" />);
  expect(screen.getByRole("progressbar", { name: "Avance" })).toHaveAttribute("aria-valuenow", "100");
});

test("Field enlaza etiqueta y error", () => {
  render(<Field label="Monto" error="Falta el monto">{(p) => <input {...p} />}</Field>);
  expect(screen.getByLabelText("Monto")).toHaveAccessibleDescription("Falta el monto");
});

function DialogHarness({ onClose }: { onClose: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)}>Abrir</button>
      {open && (
        <Dialog title="Nuevo movimiento" onClose={() => { onClose(); setOpen(false); }}>
          <input aria-label="Monto" />
          <button>Guardar</button>
        </Dialog>
      )}
    </>
  );
}

test("Dialog enfoca, atrapa el foco y cierra con Escape", async () => {
  const user = userEvent.setup();
  const onClose = vi.fn();
  render(<DialogHarness onClose={onClose} />);
  const opener = screen.getByRole("button", { name: "Abrir" });
  await user.click(opener);
  const dialog = screen.getByRole("dialog", { name: "Nuevo movimiento" });
  expect(dialog).toContainElement(document.activeElement as HTMLElement);
  expect(screen.getByLabelText("Monto")).toHaveFocus();

  const first = screen.getByRole("button", { name: "Cerrar" });
  const last = screen.getByRole("button", { name: "Guardar" });
  last.focus();
  await user.tab();
  expect(first).toHaveFocus();
  await user.tab({ shift: true });
  expect(last).toHaveFocus();

  await user.keyboard("{Escape}");
  expect(onClose).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(opener).toHaveFocus();
});

test("Escape solo cierra la ventana de arriba", async () => {
  const user = userEvent.setup();
  const below = vi.fn();
  const above = vi.fn();
  const view = (top: boolean) => (
    <>
      <Dialog title="Abajo" onClose={below}><button>Uno</button></Dialog>
      {top && <Dialog title="Arriba" onClose={above}><button>Dos</button></Dialog>}
    </>
  );
  const { rerender } = render(view(false));
  rerender(view(true));
  await user.keyboard("{Escape}");
  expect(above).toHaveBeenCalledTimes(1);
  expect(below).not.toHaveBeenCalled();
  rerender(view(false));
  expect(screen.getByRole("button", { name: "Uno" })).toHaveFocus();
  await user.keyboard("{Escape}");
  expect(below).toHaveBeenCalledTimes(1);
});

test("Segmented avisa el cambio", async () => {
  const onChange = vi.fn();
  render(
    <Segmented
      label="Tipo"
      value="expense"
      options={[{ value: "expense", label: "Salió" }, { value: "income", label: "Entró" }]}
      onChange={onChange}
    />,
  );
  expect(screen.getByRole("button", { name: "Salió" })).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByRole("button", { name: "Entró" })).toHaveAttribute("aria-pressed", "false");
  await userEvent.setup().click(screen.getByRole("button", { name: "Entró" }));
  expect(onChange).toHaveBeenCalledWith("income", screen.getByRole("button", { name: "Entró" }));
});

// jsdom no mide: con base 0 (flex-1) una etiqueta larga se salía de su pastilla en móvil.
test("Segmented reparte el ancho según el texto de cada opción", () => {
  render(<Segmented label="Secciones" value="a" options={[{ value: "a", label: "Movimientos" }]} onChange={() => {}} />);
  expect(screen.getByRole("button", { name: "Movimientos" })).toHaveClass("flex-auto", "px-2");
});

function ConfirmHarness({ onResult }: { onResult: (value: boolean) => void }) {
  const confirm = useConfirm();
  return (
    <button onClick={async () => onResult(await confirm({ message: "¿Eliminar «Café»?", tone: "danger", confirmLabel: "Eliminar" }))}>
      Borrar
    </button>
  );
}

test("la confirmación usa el verbo recibido", async () => {
  const user = userEvent.setup();
  const onResult = vi.fn();
  render(<ConfirmProvider><ConfirmHarness onResult={onResult} /></ConfirmProvider>);
  await user.click(screen.getByRole("button", { name: "Borrar" }));
  expect(screen.getByRole("button", { name: "Cancelar" })).toHaveFocus();
  await user.click(screen.getByRole("button", { name: "Eliminar" }));
  expect(onResult).toHaveBeenCalledWith(true);
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});

describe("piezas de estado", () => {
  test("Skeleton anuncia la carga", () => {
    render(<><Skeleton /><Skeleton label="Cargando saldo" /></>);
    expect(screen.getByRole("status", { name: "Cargando" })).toBeInTheDocument();
    expect(screen.getByRole("status", { name: "Cargando saldo" })).toBeInTheDocument();
  });

  test("ErrorState permite reintentar", async () => {
    const onRetry = vi.fn();
    render(<ErrorState message="No se pudo cargar." onRetry={onRetry} />);
    expect(screen.getByRole("alert")).toHaveTextContent("No se pudo cargar.");
    await userEvent.setup().click(screen.getByRole("button", { name: "Reintentar" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  test("Card, PageHeader, EmptyState y Button muestran su contenido", () => {
    render(
      <Card as="article" tone="lime">
        <PageHeader title="Metas" subtitle="Lo que avanzas" actions={<Button>Nueva meta</Button>} />
        <EmptyState title="Sin metas" text="Crea la primera." action={<Button type="submit">Crear</Button>} />
      </Card>,
    );
    expect(screen.getByRole("article")).toHaveClass("bg-lime", "text-on-accent", "min-w-0");
    expect(screen.getByRole("heading", { level: 1, name: "Metas" })).toBeInTheDocument();
    expect(screen.getByText("Lo que avanzas")).toBeInTheDocument();
    expect(screen.getByText("Crea la primera.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Nueva meta" })).toHaveAttribute("type", "button");
    expect(screen.getByRole("button", { name: "Crear" })).toHaveAttribute("type", "submit");
  });
});
