import { Check, X } from "lucide-react";
import { getPasswordChecks } from "../../utils/password";

/** Requisitos de la contraseña, marcados conforme se escribe. */
export function PasswordChecks({ password }: { password: string }) {
  return (
    <ul className="flex flex-col gap-1">
      {getPasswordChecks(password).map((check) => (
        <li key={check.label} className={`flex items-center gap-1.5 text-xs ${check.met ? "text-income" : "text-muted"}`}>
          {check.met ? <Check size={14} aria-hidden="true" className="shrink-0" /> : <X size={14} aria-hidden="true" className="shrink-0" />}
          {check.label}
          <span className="sr-only">{check.met ? ": cumplido" : ": pendiente"}</span>
        </li>
      ))}
    </ul>
  );
}
