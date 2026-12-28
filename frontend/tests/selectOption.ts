import { screen, within } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";

/** Abre un `ui/Select` (por su etiqueta o por el elemento) y pulsa la opción con ese texto. */
export async function selectOption(user: UserEvent, label: string | HTMLElement, option: string) {
  await user.click(typeof label === "string" ? screen.getByRole("combobox", { name: label }) : label);
  await user.click(within(screen.getByRole("listbox")).getByText(option));
}
