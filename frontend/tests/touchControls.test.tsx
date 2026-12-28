import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { DateField } from "../src/components/ui/DateField";
import { Field } from "../src/components/ui/Field";
import { Select } from "../src/components/ui/Select";

// En pantallas táctiles se usan los controles del sistema.
beforeEach(() => {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query === "(pointer: coarse)",
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
});

const options = [{ value: "a", label: "Ahorro" }, { value: "b", label: "Comida" }];

const select = (value: string, onChange = vi.fn()) =>
  render(
    <Field label="Cartera">
      {(props) => <Select {...props} required value={value} onChange={onChange} options={options} />}
    </Field>,
  );

it("la lista es la nativa y entrega el valor elegido", async () => {
  const onChange = vi.fn();
  select("a", onChange);
  const control = screen.getByLabelText("Cartera");
  expect(control.tagName).toBe("SELECT");
  expect(control).toHaveAttribute("aria-required", "true");
  expect(control).not.toHaveAttribute("required");
  await userEvent.selectOptions(control, "b");
  expect(onChange).toHaveBeenCalledWith("b");
});

it("un valor que no está en la lista no muestra la primera opción", () => {
  select("x");
  expect(screen.getByLabelText("Cartera")).toHaveValue("x");
});

it("la fecha es la nativa, sin botón de calendario", () => {
  const onChange = vi.fn();
  render(
    <Field label="Fecha">
      {(props) => <DateField {...props} required value="2026-12-27" onChange={onChange} />}
    </Field>,
  );
  const control = screen.getByLabelText("Fecha");
  expect(control).toHaveAttribute("type", "date");
  expect(control).toHaveValue("2026-12-27");
  expect(control).not.toHaveAttribute("required");
  expect(screen.queryByRole("button", { name: "Abrir calendario" })).not.toBeInTheDocument();
  fireEvent.change(control, { target: { value: "2026-12-03" } });
  expect(onChange).toHaveBeenCalledWith("2026-12-03");
});
