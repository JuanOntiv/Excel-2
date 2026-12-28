import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link, useNavigate } from "react-router-dom";
import { ChevronUp, History, LogOut, Settings } from "lucide-react";
import { useAuth } from "../../context/AuthContextValue";
import { useTheme } from "../../context/ThemeContextValue";
import { ThemeIcon } from "../common/ThemeIcon";
import { Dialog } from "../ui/Dialog";
import { ADMIN_ITEM } from "./navItems";

const ITEM = "flex min-h-11 w-full items-center gap-3 rounded-chip px-3 text-sm font-semibold hover:bg-chip";

export function AccountMenu({ placement }: { placement: "sidebar" | "sheet" }) {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const sheet = placement === "sheet";
  const close = () => setOpen(false);

  // La hoja de móvil ya se cierra sola con Escape (Dialog).
  useEffect(() => {
    if (!open || sheet) return;
    function onMouseDown(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onMouseDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onMouseDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, sheet]);

  async function handleLogout() {
    close();
    await logout();
    navigate("/login");
  }

  // El enlace de administración solo aparece para admins (el backend valida el rol igual).
  // En escritorio ya está en el menú lateral.
  const links = [
    { to: "/history", label: "Historial", icon: History },
    { to: "/settings", label: "Configuración", icon: Settings },
    ...(sheet && user?.is_admin ? [ADMIN_ITEM] : []),
  ];

  const items = (
    <div className="flex flex-col gap-1">
      {links.map(({ to, label, icon: Icon }) => (
        <Link key={to} to={to} onClick={close} className={ITEM}>
          <Icon size={18} aria-hidden="true" />
          {label}
        </Link>
      ))}
      <button type="button" onClick={(e) => toggleTheme(e.currentTarget)} className={ITEM}>
        <ThemeIcon size={18} />
        {theme === "dark" ? "Modo claro" : "Modo oscuro"}
      </button>
      <button type="button" onClick={handleLogout} className={`${ITEM} text-danger`}>
        <LogOut size={18} aria-hidden="true" />
        Cerrar sesión
      </button>
    </div>
  );

  const avatar = (
    <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-chip text-sm font-bold">
      {user?.name?.[0]?.toUpperCase() ?? "?"}
    </span>
  );

  if (sheet) {
    return (
      <>
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Cuenta"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full"
        >
          {avatar}
        </button>
        {/* Portal: el encabezado fijo crea su propio apilamiento y la barra inferior taparía la hoja. */}
        {open &&
          createPortal(
            <Dialog title="Cuenta" onClose={close}>
              <p className="text-sm font-semibold">{user?.name}</p>
              <p className="mb-3 text-sm text-muted">{user?.mail}</p>
              {items}
            </Dialog>,
            document.body
          )}
      </>
    );
  }

  return (
    <div className="relative" ref={ref}>
      {open && (
        <div className="absolute bottom-full left-0 z-50 mb-2 w-56 rounded-control border border-line bg-card p-2 shadow-xl">
          {items}
        </div>
      )}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label={`Cuenta de ${user?.name ?? ""}`}
        title="Cuenta"
        className={`flex min-h-11 w-full items-center justify-center gap-3 rounded-control hover:bg-chip min-[68.75rem]:justify-start min-[68.75rem]:px-2 min-[68.75rem]:py-1 ${open ? "bg-chip" : ""}`}
      >
        {avatar}
        <span className="hidden min-w-0 flex-1 text-left min-[68.75rem]:block">
          <span className="block truncate text-sm font-semibold">{user?.name}</span>
          <span className="block truncate text-xs text-muted">{user?.mail}</span>
        </span>
        <ChevronUp
          size={16}
          aria-hidden="true"
          className={`hidden shrink-0 text-muted transition-transform min-[68.75rem]:block ${open ? "rotate-180" : ""}`}
        />
      </button>
    </div>
  );
}
