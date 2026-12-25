import { useCallback, useState } from "react";
import type { ReactNode } from "react";
import { Button } from "../components/ui/Button";
import { Dialog } from "../components/ui/Dialog";

export interface ConfirmOptions {
  title?: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "default" | "danger";
}

export interface PendingConfirm extends ConfirmOptions {
  resolve: (value: boolean) => void;
}

export type ConfirmContextType = (options: ConfirmOptions | string) => Promise<boolean>;

import { ConfirmContext } from "./ConfirmContextValue";

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState<PendingConfirm | null>(null);

  const confirm = useCallback((options: ConfirmOptions | string) => {
    const opts = typeof options === "string" ? { message: options } : options;
    return new Promise<boolean>((resolve) => {
      setPending({ ...opts, resolve });
    });
  }, []);

  function handle(result: boolean) {
    pending?.resolve(result);
    setPending(null);
  }

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {pending && (
        <Dialog title={pending.title ?? "Confirmar"} onClose={() => handle(false)}>
          <p className="mb-5 text-sm text-muted">{pending.message}</p>
          <div className="flex gap-3">
            <Button variant="secondary" className="flex-1" autoFocus onClick={() => handle(false)}>
              {pending.cancelLabel ?? "Cancelar"}
            </Button>
            <Button
              variant={pending.tone === "danger" ? "danger" : "primary"}
              className="flex-1"
              onClick={() => handle(true)}
            >
              {pending.confirmLabel ?? "Confirmar"}
            </Button>
          </div>
        </Dialog>
      )}
    </ConfirmContext.Provider>
  );
}
