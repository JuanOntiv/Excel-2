import { Link } from "react-router-dom";
import { Logo, Wordmark } from "../brand/Logo";
import { ThemeToggle } from "../common/ThemeToggle";
import { NotificationBell } from "../notifications/NotificationBell";
import { AccountMenu } from "./AccountMenu";

export function MobileHeader() {
  return (
    <header className="sticky top-0 z-40 flex min-h-16 items-center justify-between gap-3 bg-canvas px-4 py-2 md:hidden">
      <Link to="/dashboard" aria-label="Inicio de Finsy" className="flex min-h-11 items-center gap-2">
        <Logo size={32} />
        <Wordmark className="pb-1 text-ink" />
      </Link>
      <div className="flex shrink-0 items-center gap-1">
        <ThemeToggle look="plain" />
        <NotificationBell align="right" />
        <AccountMenu placement="sheet" />
      </div>
    </header>
  );
}
