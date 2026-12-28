import { useState } from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DateField } from "../src/components/ui/DateField";
import { Dialog } from "../src/components/ui/Dialog";
import { Field } from "../src/components/ui/Field";

const WARNING = "Escribe la fecha como dd/mm/aaaa.";

interface Props {
  initial?: string;
  required?: boolean;
  disabled?: boolean;
  onChange?: (value: string) => void;
}

function Controlled({ initial = "", required, disabled, onChange }: Props) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <Field label="Fecha">
        {(field) => (
          <DateField
            {...field}
            value={value}
            required={required}
            disabled={disabled}
            onChange={(next) => {
              onChange?.(next);
              setValue(next);
            }}
          />
        )}
      </Field>
      <button type="button" onClick={() => setValue("")}>Limpiar filtros</button>
    </>
  );
}

function setup(props: Props = {}) {
  const user = userEvent.setup();
  const onChange = vi.fn();
  render(<Controlled {...props} onChange={onChange} />);
  const input = screen.getByRole("textbox", { name: "Fecha" });
  const button = screen.getByRole("button", { name: "Abrir calendario" });
  return { user, onChange, input, button };
}

const calendar = () => screen.queryByRole("dialog", { name: "Calendario" });
const day = (name: string) => screen.getByRole("button", { name });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 27, 12));
});

afterEach(() => {
  vi.useRealTimers();
});

describe("DateField", () => {
  it("muestra el valor", () => {
    const { input } = setup({ initial: "2026-12-01" });

    expect(input).toHaveValue("01/12/2026");
    expect(input).toHaveAttribute("inputmode", "numeric");
    expect(input).toHaveAttribute("placeholder", "dd/mm/aaaa");
  });

  it("escribir a mano", async () => {
    const { user, onChange, input } = setup();

    await user.type(input, "05012027");

    expect(input).toHaveValue("05/01/2027");
    expect(onChange).toHaveBeenLastCalledWith("2027-01-05");
  });

  it("acepta las barras tecleadas y se puede borrar hacia atrás", async () => {
    const { user, onChange, input } = setup();

    await user.type(input, "5/1/2027");
    expect(input).toHaveValue("5/1/2027");
    expect(onChange).toHaveBeenLastCalledWith("2027-01-05");
    await user.tab();
    expect(input).toHaveValue("05/01/2027");

    await user.type(input, "{Backspace>10}");
    expect(input).toHaveValue("");
  });

  it.each([" 05/01/2027", "- 05.01.2027 ", "/5/1/2027 "])("pegar con separadores de más: %j", async (pasted) => {
    const { user, onChange, input } = setup();

    await user.click(input);
    await user.paste(pasted);

    expect(onChange).toHaveBeenLastCalledWith("2027-01-05");
    await user.tab();
    expect(input).toHaveValue("05/01/2027");
  });

  it.each(["31/02/2026", "1/1/26", "05/0"])("fecha inválida: %s", async (text) => {
    const { user, onChange, input } = setup();

    await user.type(input, text);
    expect(screen.queryByText(WARNING)).not.toBeInTheDocument();
    await user.tab();

    expect(onChange).toHaveBeenLastCalledWith("");
    expect(screen.getByText(WARNING)).toBeInTheDocument();
    expect(input).toHaveValue(text);
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAccessibleDescription(WARNING);
  });

  it("estropear una fecha válida no borra el texto", async () => {
    const { user, onChange, input } = setup({ initial: "2026-12-01" });

    await user.type(input, "{Backspace}");

    expect(onChange).toHaveBeenLastCalledWith("");
    expect(input).toHaveValue("01/12/202");
  });

  it("borrar el día y volver a teclearlo no reparte mes ni año", async () => {
    const { user, onChange, input } = setup({ initial: "2026-12-27" });

    await user.type(input, "{Backspace}{Backspace}", { initialSelectionStart: 2, initialSelectionEnd: 2 });
    expect(input).toHaveValue("/12/2026");
    expect(onChange).toHaveBeenLastCalledWith("");
    await user.keyboard("05");

    expect(input).toHaveValue("05/12/2026");
    expect(onChange).toHaveBeenLastCalledWith("2026-12-05");
  });

  it.each([
    ["delante del año", 6, "2025", "27/12/20252026"],
    ["en el día", 2, "8", "278/12/2026"],
    ["al final", 10, "1", "27/12/20261"],
  ])("lo que sobra %s no recorta el año y no se guarda", async (_, caret, typed, text) => {
    const { user, onChange, input } = setup({ initial: "2026-12-27" });

    await user.type(input, typed, { initialSelectionStart: caret, initialSelectionEnd: caret });

    expect(input).toHaveValue(text);
    expect(onChange).toHaveBeenLastCalledWith("");
    expect(onChange.mock.calls.flat().filter(Boolean)).toEqual([]);
  });

  it("acepta pegar AAAA-MM-DD", async () => {
    const { user, onChange, input } = setup();

    await user.click(input);
    await user.paste(" 2027-01-05 ");

    expect(input).toHaveValue("05/01/2027");
    expect(onChange).toHaveBeenLastCalledWith("2027-01-05");
  });

  it("el texto sigue al valor", async () => {
    const { user, input } = setup({ initial: "2026-12-01" });

    await user.click(day("Limpiar filtros"));

    expect(input).toHaveValue("");
  });

  it("disabled no abre", async () => {
    const { user, input, button } = setup({ disabled: true });

    await user.click(button);

    expect(input).toBeDisabled();
    expect(calendar()).not.toBeInTheDocument();
  });

  it("required solo se anuncia, sin validación nativa", () => {
    const { input } = setup({ required: true });

    expect(input).toHaveAttribute("aria-required", "true");
    expect(input).not.toHaveAttribute("required");
  });
});

describe("Calendar", () => {
  it("elegir en el calendario", async () => {
    const { user, onChange, input, button } = setup();

    await user.click(button);
    await user.click(day("3 de diciembre de 2026"));

    expect(onChange).toHaveBeenLastCalledWith("2026-12-03");
    expect(input).toHaveValue("03/12/2026");
    expect(calendar()).not.toBeInTheDocument();
    expect(button).toHaveFocus();
  });

  it("empieza en lunes", async () => {
    const { user, button } = setup();

    await user.click(button);

    expect(screen.getByRole("grid")).toBeInTheDocument();
    expect(screen.getAllByRole("columnheader")[0]).toHaveAccessibleName("lunes");
    // El 1 de diciembre de 2026 es martes: va en la segunda columna.
    const firstWeek = within(screen.getAllByRole("row")[1]).getAllByRole("gridcell");
    expect(within(firstWeek[1]).getByRole("button")).toHaveAccessibleName("1 de diciembre de 2026");
  });

  it("marca el valor y el día de hoy", async () => {
    const { user, button } = setup({ initial: "2026-12-01" });

    await user.click(button);

    expect(day("1 de diciembre de 2026")).toHaveFocus();
    expect(day("1 de diciembre de 2026").closest('[role="gridcell"]')).toHaveAttribute("aria-selected", "true");
    expect(day("27 de diciembre de 2026")).toHaveAttribute("aria-current", "date");
  });

  it.each([
    ["", "{ArrowRight}", "2026-12-28"],
    ["", "{ArrowLeft}", "2026-12-26"],
    ["", "{ArrowUp}", "2026-12-20"],
    ["", "{ArrowDown}", "2027-01-03"],
    ["", "{Home}", "2026-12-21"],
    ["", "{End}", "2026-12-27"],
    ["", "{PageDown}", "2027-01-27"],
    ["", "{PageUp}", "2026-11-27"],
    ["2027-01-31", "{PageDown}", "2027-02-28"],
  ])("teclado: desde %s, %s", async (initial, key, expected) => {
    const { user, onChange, button } = setup({ initial });

    await user.click(button);
    await user.keyboard(`${key}{Enter}`);

    expect(onChange).toHaveBeenLastCalledWith(expected);
    expect(button).toHaveFocus();
  });

  it("cambia de mes con los botones", async () => {
    const { user, button } = setup();
    await user.click(button);

    await user.click(day("Mes siguiente"));
    expect(screen.getByRole("combobox", { name: "Mes" })).toHaveTextContent("Enero");
    expect(screen.getByRole("combobox", { name: "Año" })).toHaveTextContent("2027");
    await user.click(day("Mes anterior"));
    expect(screen.getByRole("combobox", { name: "Mes" })).toHaveTextContent("Diciembre");
    expect(day("Mes anterior")).toHaveFocus();
  });

  it("elegir mes y año no cierra el calendario", async () => {
    const { user, button } = setup();
    await user.click(button);

    await user.click(screen.getByRole("combobox", { name: "Mes" }));
    // Un toque en la lista o en su barra de desplazamiento, que están en otro portal.
    fireEvent.pointerDown(screen.getByRole("listbox").parentElement!);
    expect(calendar()).toBeInTheDocument();
    await user.click(screen.getByRole("option", { name: "Marzo" }));
    await user.click(screen.getByRole("combobox", { name: "Año" }));
    await user.click(screen.getByRole("option", { name: "2030" }));

    expect(calendar()).toBeInTheDocument();
    expect(day("27 de marzo de 2030")).toBeInTheDocument();
  });

  it.each([
    ["", "2016", "2036"],
    ["1990-05-10", "1990", "2036"],
    ["2050-05-10", "2016", "2050"],
  ])("los años con valor %s van de %s a %s", async (initial, first, last) => {
    const { user, button } = setup({ initial });
    await user.click(button);

    await user.click(screen.getByRole("combobox", { name: "Año" }));

    const years = screen.getAllByRole("option").map((option) => option.textContent);
    expect([years[0], years.at(-1)]).toEqual([first, last]);
  });

  it("Escape dentro de una ventana cierra solo el calendario y Tab no sale de él", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(
      <Dialog title="Ventana" onClose={onClose}>
        <Controlled />
      </Dialog>,
    );
    const button = screen.getByRole("button", { name: "Abrir calendario" });

    await user.click(button);
    for (let i = 0; i < 9; i++) {
      await user.tab();
      expect(calendar()).toContainElement(document.activeElement as HTMLElement);
    }
    await user.tab({ shift: true });
    expect(calendar()).toContainElement(document.activeElement as HTMLElement);

    // Con la lista de meses abierta, Escape la cierra a ella y Tab pasa al siguiente control.
    const month = screen.getByRole("combobox", { name: "Mes" });
    await user.click(month);
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(calendar()).toBeInTheDocument();
    await user.click(month);
    await user.tab();
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Año" })).toHaveFocus();

    await user.keyboard("{Escape}");
    expect(calendar()).not.toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    expect(button).toHaveFocus();
  });

  it("dentro de una ventana, el calendario y sus listas quedan dentro de ella", async () => {
    const user = userEvent.setup();
    render(
      <Dialog title="Ventana" onClose={() => {}}>
        <Controlled />
      </Dialog>,
    );
    const dialog = screen.getByRole("dialog", { name: "Ventana" });

    await user.click(screen.getByRole("button", { name: "Abrir calendario" }));
    expect(dialog).toContainElement(calendar());
    await user.click(screen.getByRole("combobox", { name: "Mes" }));
    expect(dialog).toContainElement(screen.getByRole("listbox"));
  });

  it("toque fuera o volver al texto cierran", async () => {
    const { user, input, button } = setup();

    await user.click(button);
    await user.click(document.body);
    expect(calendar()).not.toBeInTheDocument();

    await user.click(button);
    await user.click(input);
    expect(calendar()).not.toBeInTheDocument();
  });

  it("el botón con el calendario abierto lo cierra y se queda el foco", async () => {
    const { user, button } = setup();
    await user.click(button);

    // Como Safari: el clic no enfoca el botón por sí solo.
    fireEvent.click(button);

    expect(calendar()).not.toBeInTheDocument();
    expect(button).toHaveFocus();
  });

  it("desplaza el menú hasta el día enfocado con el teclado", async () => {
    const scrolled: [Element, unknown][] = [];
    Element.prototype.scrollIntoView = function (this: Element, options?: unknown) {
      scrolled.push([this, options]);
    };
    try {
      const { user, button } = setup();
      await user.click(button);
      await user.keyboard("{ArrowDown}");

      expect(scrolled.at(-1)).toEqual([day("3 de enero de 2027"), { block: "nearest" }]);
    } finally {
      delete (Element.prototype as Partial<Element>).scrollIntoView;
    }
  });

  it("deja un margen de 4 px para que quepa en pantallas de 320 px", async () => {
    const { user, button } = setup();

    await user.click(button);

    expect(calendar()!.parentElement!.style.left).toBe("4px");
  });

  it("Borrar si es opcional", async () => {
    const { user, onChange, input, button } = setup({ initial: "2026-12-01" });

    await user.click(button);
    await user.click(day("Borrar"));

    expect(onChange).toHaveBeenLastCalledWith("");
    expect(input).toHaveValue("");
    expect(calendar()).not.toBeInTheDocument();
  });

  it("Borrar también quita un texto inválido", async () => {
    const { user, input, button } = setup();

    await user.type(input, "31/02/2026");
    await user.click(button);
    await user.click(day("Borrar"));

    expect(input).toHaveValue("");
    expect(screen.queryByText(WARNING)).not.toBeInTheDocument();
  });

  it("sin Borrar si es obligatorio; Hoy elige hoy", async () => {
    const { user, onChange, button } = setup({ required: true });

    await user.click(button);
    expect(screen.queryByRole("button", { name: "Borrar" })).not.toBeInTheDocument();
    await user.click(day("Hoy"));

    expect(onChange).toHaveBeenLastCalledWith("2026-12-27");
    expect(calendar()).not.toBeInTheDocument();
  });
});
