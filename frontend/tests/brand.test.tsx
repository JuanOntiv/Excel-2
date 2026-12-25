import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { APP_NAME } from "../src/brand";
import { Logo, Wordmark } from "../src/components/brand/Logo";

test("la marca se llama Finsy y el logo tiene nombre accesible", () => {
  render(<><Logo /><Wordmark /></>);
  expect(APP_NAME).toBe("Finsy");
  expect(screen.getByRole("img", { name: "Finsy" }).tagName).toBe("svg");
  expect(screen.getByText("finsy")).toBeInTheDocument();
});
