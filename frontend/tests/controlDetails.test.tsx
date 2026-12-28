import { createRef, useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { MovementFilters } from "../src/components/movements/MovementFilters";
import { EMPTY_FILTERS } from "../src/components/transactions/transactionFilters";
import { DateField } from "../src/components/ui/DateField";
import { Field } from "../src/components/ui/Field";
import { Select } from "../src/components/ui/Select";

const options = [{ value: "a", label: "Ahorro" }];

function field(props: Partial<React.ComponentProps<typeof Select>> = {}) {
  return render(
    <Field label="Cartera">
      {(aria) => <Select {...aria} value="a" options={options} onChange={() => {}} {...props} />}
    </Field>,
  );
}

describe("detalles de Select y DateField", () => {
  it("un valor que ya no está en la lista se nombra en vez de verse en blanco", () => {
    field({ value: "x", missingLabel: "Cartera no disponible" });
    expect(screen.getByRole("combobox")).toHaveTextContent("Cartera no disponible");
  });

  it("sin valor no se muestra el aviso de no disponible", () => {
    field({ value: "", missingLabel: "Cartera no disponible" });
    expect(screen.getByRole("combobox")).toHaveTextContent("");
  });

  it("entrega el control para poder llevarle el foco", () => {
    const ref = createRef<HTMLElement>();
    field({ ref });
    expect(ref.current).toBe(screen.getByRole("combobox"));
  });

  it("tocar la etiqueta con la lista abierta la cierra", async () => {
    const user = userEvent.setup();
    field();
    await user.click(screen.getByRole("combobox"));
    await user.click(screen.getByText("Cartera"));
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("el menú se cierra cuando el campo sale de la vista", async () => {
    const user = userEvent.setup();
    field();
    const trigger = screen.getByRole("combobox");
    await user.click(trigger);
    vi.spyOn(trigger, "getBoundingClientRect").mockReturnValue(
      { top: -80, bottom: -36, left: 0, right: 200, width: 200, height: 44 } as DOMRect,
    );
    fireEvent.scroll(document);
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("el calendario anuncia el mes al cambiarlo", async () => {
    const user = userEvent.setup();
    render(<Field label="Fecha">{(aria) => <DateField {...aria} value="2026-12-27" onChange={() => {}} />}</Field>);
    await user.click(screen.getByRole("button", { name: "Abrir calendario" }));
    await user.click(screen.getByRole("button", { name: "Mes siguiente" }));
    const live = document.querySelector('[aria-live="polite"]');
    expect(live).toHaveTextContent("Enero de 2027");
  });

  it("una fecha mal escrita como único filtro ofrece limpiar", async () => {
    const user = userEvent.setup();
    function Filters() {
      const [filters, setFilters] = useState(EMPTY_FILTERS);
      return <MovementFilters filters={filters} onChange={setFilters} categories={[]} resultCount={0} totalCount={0} />;
    }
    render(<Filters />);
    await user.click(screen.getByRole("button", { name: "Más filtros" }));
    await user.type(screen.getByLabelText("Desde"), "31/02/2026");
    await user.click(screen.getByRole("button", { name: "Limpiar filtros" }));
    expect(screen.getByLabelText("Desde")).toHaveValue("");
    expect(screen.queryByRole("button", { name: "Limpiar filtros" })).not.toBeInTheDocument();
  });
});
