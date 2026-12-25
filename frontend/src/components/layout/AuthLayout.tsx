import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { APP_NAME } from "../../brand";
import { Logo, Wordmark } from "../brand/Logo";
import { ThemeToggle } from "../common/ThemeToggle";
import { Card } from "../ui/Card";

/** Pantallas de entrada: formulario a la izquierda y, en escritorio, la marca a la derecha. */
export function AuthLayout({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="grid min-h-dvh grid-cols-1 bg-canvas text-ink md:grid-cols-2">
      <div className="flex min-w-0 flex-col px-4 py-4">
        <div className="self-end">
          <ThemeToggle />
        </div>
        <main className="m-auto flex w-full max-w-sm flex-col gap-4 py-6">
          <Link to="/" aria-label={`Inicio de ${APP_NAME}`} className="flex min-h-11 items-center gap-2.5 self-center">
            <Logo size={40} />
            <Wordmark className="pb-1" />
          </Link>
          <Card>
            <h1 className="mb-5 text-2xl font-extrabold">{title}</h1>
            {children}
          </Card>
        </main>
      </div>

      <aside aria-hidden="true" className="m-4 hidden flex-col justify-end gap-10 rounded-card bg-hero p-10 text-white md:flex">
        <svg viewBox="0 0 300 220" className="w-full max-w-md self-center">
          <rect x="20" y="130" width="70" height="90" rx="18" fill="#ffffff" />
          <rect x="115" y="70" width="70" height="150" rx="18" fill="#ffffff" />
          <rect x="210" y="0" width="70" height="220" rx="18" className="fill-lime" />
        </svg>
        <p className="text-4xl font-extrabold tracking-tight">Tu dinero, a tu ritmo</p>
      </aside>
    </div>
  );
}
