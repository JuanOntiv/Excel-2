import { useState } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Dialog } from "../src/components/ui/Dialog";
import { Field } from "../src/components/ui/Field";
import { Popover } from "../src/components/ui/Popover";
import { Select } from "../src/components/ui/Select";
import type { SelectOption } from "../src/components/ui/Select";
import { selectOption } from "./selectOption";

const OPTIONS: SelectOption[] = [
  { value: "a", label: "Ahorro" },
  { value: "b", label: "Comida" },
  { value: "c", label: "Casa" },
];

interface Props {
  initial?: string;
  options?: SelectOption[];
  disabled?: boolean;
  onChange?: (value: string) => void;
}

function Controlled({ initial = "", options = OPTIONS, disabled, onChange }: Props) {
  const [value, setValue] = useState(initial);
  return (
    <Field label="Cartera">
      {(field) => (
        <Select
          {...field}
          value={value}
          options={options}
          disabled={disabled}
          onChange={(next) => {
            onChange?.(next);
            setValue(next);
          }}
        />
      )}
    </Field>
  );
}

function setup(props: Props = {}) {
  const user = userEvent.setup();
  const onChange = vi.fn();
  const view = render(<Controlled {...props} onChange={onChange} />);
  return { user, onChange, view, trigger: screen.getByRole("combobox", { name: "Cartera" }) };
}

describe("Select", () => {
  it("abre y elige con el ratón", async () => {
    const { user, onChange, trigger } = setup();

    await selectOption(user, "Cartera", "Comida");

    expect(onChange).toHaveBeenCalledWith("b");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(trigger).toHaveTextContent("Comida");
    expect(trigger).toHaveValue("b");
    expect(trigger).toHaveFocus();
  });

  it("marca la opción elegida y la activa", async () => {
    const { user, trigger } = setup({ initial: "b" });

    await user.click(trigger);

    const option = screen.getByRole("option", { name: "Comida" });
    expect(option).toHaveAttribute("aria-selected", "true");
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(trigger).toHaveAttribute("aria-controls", screen.getByRole("listbox").id);
    expect(trigger).toHaveAttribute("aria-activedescendant", option.id);
  });

  it("teclado", async () => {
    const { user, onChange, trigger } = setup();
    trigger.focus();

    await user.keyboard("{ArrowDown}{ArrowDown}{Enter}");
    expect(onChange).toHaveBeenLastCalledWith("b");
    await user.keyboard("{End} ");
    expect(onChange).toHaveBeenLastCalledWith("c");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    await user.keyboard("{Home}{Enter}");
    expect(onChange).toHaveBeenLastCalledWith("a");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("búsqueda al teclear", async () => {
    const { user, onChange, trigger } = setup();
    trigger.focus();

    await user.keyboard("cas{Enter}");

    expect(onChange).toHaveBeenCalledWith("c");
  });

  it("la búsqueda ignora acentos y admite espacios", async () => {
    const { user, onChange, trigger } = setup({
      options: [...OPTIONS, { value: "d", label: "Crédito fácil" }],
    });
    trigger.focus();

    await user.keyboard("credito f{Enter}");

    expect(onChange).toHaveBeenCalledWith("d");
  });

  it("repetir una letra recorre las opciones que empiezan por ella", async () => {
    const { user, trigger } = setup();
    trigger.focus();
    const active = () => document.getElementById(trigger.getAttribute("aria-activedescendant")!);

    await user.keyboard("c");
    expect(active()).toHaveTextContent("Comida");
    await user.keyboard("c");
    expect(active()).toHaveTextContent("Casa");
    await user.keyboard("c");
    expect(active()).toHaveTextContent("Comida");
  });

  it("dentro de una ventana, la lista queda dentro de ella", async () => {
    const user = userEvent.setup();
    render(
      <Dialog title="Ventana" onClose={() => {}}>
        <Controlled />
      </Dialog>,
    );

    await user.click(screen.getByRole("combobox", { name: "Cartera" }));

    expect(screen.getByRole("dialog", { name: "Ventana" })).toContainElement(screen.getByRole("listbox"));
  });

  it.each(["click", "Enter"])("al abrir con %s desplaza hasta la elegida, ya con el alto del menú puesto", async (how) => {
    const scrolled: [string | null, string][] = [];
    Element.prototype.scrollIntoView = function (this: Element) {
      scrolled.push([this.textContent, this.closest<HTMLElement>('[role="listbox"]')!.parentElement!.style.maxHeight]);
    };
    try {
      const options = Array.from({ length: 30 }, (_, i) => ({ value: String(i + 1), label: `Opción ${i + 1}` }));
      const { user, trigger } = setup({ initial: "25", options });

      if (how === "click") await user.click(trigger);
      else {
        trigger.focus();
        await user.keyboard("{Enter}");
      }

      expect(scrolled.at(-1)).toEqual(["Opción 25", expect.stringMatching(/px$/)]);
    } finally {
      delete (Element.prototype as Partial<Element>).scrollIntoView;
    }
  });

  it("Escape y Tab cierran sin elegir", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const onChange = vi.fn();
    render(
      <Dialog title="Ventana" onClose={onClose}>
        <Controlled onChange={onChange} />
        <button type="button">Guardar</button>
      </Dialog>,
    );
    const trigger = screen.getByRole("combobox", { name: "Cartera" });

    await user.click(trigger);
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    expect(trigger).toHaveFocus();

    await user.click(trigger);
    await user.tab();
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Guardar" })).toHaveFocus();
    expect(onChange).not.toHaveBeenCalled();
  });

  it("toque fuera cierra", async () => {
    const { user, onChange, trigger } = setup();

    await user.click(trigger);
    await user.click(document.body);

    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
  });

  it("value ausente y opciones que llegan después", async () => {
    const { user, onChange, view, trigger } = setup({ initial: "x", options: [] });

    await user.click(trigger);
    await user.keyboard("{ArrowDown}");
    view.rerender(<Controlled initial="x" options={OPTIONS} onChange={onChange} />);

    expect(screen.getAllByRole("option")).toHaveLength(3);
    expect(trigger).toHaveValue("x");
    expect(trigger).toHaveTextContent("");
    expect(onChange).not.toHaveBeenCalled();
  });

  it("disabled no abre", async () => {
    const { user, trigger } = setup({ disabled: true });

    await user.click(trigger);

    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("pulsar en el menú o en su barra no quita el foco al disparador", async () => {
    const { user, trigger } = setup();
    await user.click(trigger);
    const menu = screen.getByRole("listbox").parentElement!;

    // fireEvent devuelve false cuando se canceló la acción por defecto (mover el foco).
    expect(fireEvent.mouseDown(menu)).toBe(false);
    expect(fireEvent.mouseDown(screen.getByRole("option", { name: "Casa" }))).toBe(false);
  });

  it("se cierra cuando el foco sale del disparador", async () => {
    const { user, trigger } = setup();
    await user.click(trigger);

    act(() => trigger.blur());

    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("se cierra si se deshabilita y no se reabre solo", async () => {
    const { user, view, trigger, onChange } = setup();
    await user.click(trigger);

    view.rerender(<Controlled disabled onChange={onChange} />);
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    view.rerender(<Controlled onChange={onChange} />);
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });
});

describe("Popover", () => {
  it("deja enfocar los controles de su contenido, como los días de un calendario", () => {
    render(
      <Popover anchorRef={{ current: null }} onClose={() => {}}>
        <p>Enero</p>
        <button type="button">1</button>
      </Popover>,
    );

    expect(fireEvent.mouseDown(screen.getByRole("button", { name: "1" }))).toBe(true);
    expect(fireEvent.mouseDown(screen.getByText("Enero"))).toBe(false);
  });

  it("un toque en un menú abierto después no lo cierra, pero sí al revés", () => {
    const first = vi.fn();
    const second = vi.fn();
    const anchorRef = { current: null };
    render(
      <>
        <Popover anchorRef={anchorRef} onClose={first}>Calendario</Popover>
        <Popover anchorRef={anchorRef} onClose={second}>Lista</Popover>
      </>,
    );

    fireEvent.pointerDown(screen.getByText("Lista"));
    expect(first).not.toHaveBeenCalled();
    expect(second).not.toHaveBeenCalled();
    fireEvent.pointerDown(screen.getByText("Calendario"));
    expect(second).toHaveBeenCalledTimes(1);
    expect(first).not.toHaveBeenCalled();
  });
});
