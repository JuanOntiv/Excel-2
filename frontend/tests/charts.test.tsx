import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { CategoryBars } from "../src/components/charts/CategoryBars";
import { TimeBarChart } from "../src/components/charts/TimeBarChart";
import type { Category, Transaction } from "../src/types";
import { formatAxisAmount } from "../src/utils/date";

const stamp = { is_active: true, created_at: "2026-01-01", updated_at: "2026-01-01" };
const category = (id: string): Category => ({ ...stamp, id, user_id: "u", name: `Cat ${id}`, type: "expense", is_hidden: false, color: null });
const movement = (id: string, amount: number): Transaction => ({ ...stamp, id, user_id: "u", name: id, description: null, amount, type: "expense", date: "2026-01-02", category_id: id, wallet_id: null, wallet_ids: [] });

describe("gráficas", () => {
  it("las barras por categoría van de mayor a menor y se pueden ver todas", async () => {
    const ids = ["a", "b", "c"];
    render(<CategoryBars title="Salió por categoría" limit={2} categories={ids.map(category)} transactions={[movement("a", 10), movement("b", 30), movement("c", 20)]} />);
    expect(screen.getAllByRole("listitem").map((li) => li.textContent)).toEqual([expect.stringContaining("Cat b"), expect.stringContaining("Cat c")]);
    await userEvent.setup().click(screen.getByRole("button", { name: "Ver todas (3)" }));
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
  });

  it("al comparar nombra las dos series", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    render(<TimeBarChart compare period="week" transactions={[movement("a", 10)]} />);
    expect(screen.getByText("Entró")).toBeInTheDocument();
    expect(screen.getByText("Salió")).toBeInTheDocument();
  });

  it("la gráfica tiene un nombre que resume sus datos", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 0, 3));
    vi.spyOn(console, "warn").mockImplementation(() => {});
    render(<TimeBarChart compare title="Entró y salió" period="week" transactions={[movement("a", 10)]} />);
    expect(screen.getByRole("figure", { name: "Gráfica de barras. Entró y salió · Por día: entró $0.00, salió $10.00" })).toBeInTheDocument();
    vi.useRealTimers();
  });

  it("las marcas del eje no se repiten al pasar de mil", () => {
    expect([0, 350, 700, 1050, 1400].map(formatAxisAmount)).toEqual(["$0", "$350", "$700", "$1.1k", "$1.4k"]);
    expect([13000, 2_500_000].map(formatAxisAmount)).toEqual(["$13k", "$2.5M"]);
  });

  it("la gráfica por día abre en el último día, no en el más viejo", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const width = vi.spyOn(Element.prototype, "scrollWidth", "get").mockReturnValue(900);
    render(<TimeBarChart period="month" transactions={[movement("a", 10)]} />);
    expect(screen.getByRole("figure").scrollLeft).toBe(900);
    width.mockRestore();
  });
});
