"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useSession } from "next-auth/react";
import { hasPermission } from "@/lib/auth/permissions";
import { swalToast } from "@/lib/swal";
import { PinInput } from "@/components/base/pin-input";
import { PIN_LENGTH } from "@/lib/station/pin";
import { DialogComponent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { ShieldCheck } from "lucide-react";
import {
  POS_SUPERVISOR_PIN_DEFAULT,
  POS_SUPERVISOR_STORAGE_KEY,
} from "@/lib/pos/config";

interface SupervisorContextValue {
  required: boolean;
  setRequired: (value: boolean) => void;
  setPin: (pin: string) => void;
  requestSupervisor: (action: string, opts?: { force?: boolean }) => Promise<boolean>;
  /**
   * Artículos que ya se llevaron a la mesa: no se quitan ni disminuyen salvo que el negocio lo
   * haya configurado en «Aprobación de supervisor»; entonces lo autoriza un supervisor o gerente.
   */
  approveServedChange: (label: string) => Promise<boolean>;
}

const SupervisorContext = createContext<SupervisorContextValue>({
  required: false,
  setRequired: () => undefined,
  setPin: () => undefined,
  requestSupervisor: async () => true,
  approveServedChange: async () => true,
});

export function useSupervisor() {
  return useContext(SupervisorContext);
}

/**
 * 6.19 – Aprobación de supervisor. En demo el PIN se guarda en localStorage;
 * en producción se valida contra el permiso RBAC `supervisor.approve`.
 */
export function SupervisorProvider({ children }: { children: ReactNode }) {
  const [required, setRequiredState] = useState(false);
  const [pin, setPinState] = useState("");
  const [open, setOpen] = useState(false);
  const [action, setAction] = useState("");
  const [error, setError] = useState("");
  const [checking, setChecking] = useState(false);
  const resolver = useRef<((ok: boolean) => void) | null>(null);
  const { data: session } = useSession();
  const [policy, setPolicy] = useState<{ required: boolean; actions: string[] }>({ required: false, actions: [] });
  useEffect(() => {
    fetch("/api/pos/supervisor", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => d.ok && setPolicy({ required: Boolean(d.settings.required), actions: d.settings.actions ?? [] }))
      .catch(() => undefined);
  }, []);

  const requestSupervisor = useCallback(
    (act: string, opts?: { force?: boolean }) =>
      new Promise<boolean>((resolve) => {
        if (!required && !opts?.force) {
          resolve(true);
          return;
        }
        setAction(act);
        setPin("");
        setError("");
        setOpen(true);
        resolver.current = resolve;
      }),
    [required]
  );

  const approveServedChange = useCallback(
    async (label: string) => {
      const configured = policy.required && policy.actions.includes("served_items");
      if (!configured) {
        swalToast("Ya se llevó a la mesa: no se puede quitar ni disminuir. Pide autorización a un supervisor.", "warning");
        return false;
      }
      // Quien ya tiene permiso de supervisor/gerente autoriza directamente.
      if (hasPermission(session, "supervisor.approve")) return true;
      return requestSupervisor(label, { force: true });
    },
    [policy, session, requestSupervisor]
  );

  const setRequired = (value: boolean) => setRequiredState(value);
  const setPin = (value: string) => setPinState(value);

  const finish = (ok: boolean) => {
    setOpen(false);
    resolver.current?.(ok);
    resolver.current = null;
  };

  const confirm = async (value?: string) => {
    const typed = value ?? pin;
    if (typed.length !== PIN_LENGTH || checking) return;
    setChecking(true);
    const data = await fetch("/api/pos/supervisor", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pin: typed }),
    })
      .then((r) => r.json())
      .catch(() => null);
    setChecking(false);
    // Mientras ningún supervisor tenga PIN propio se conserva la clave de siempre.
    const legacy = data?.ok && data.configured === false;
    const expected = (typeof window !== "undefined" && localStorage.getItem(POS_SUPERVISOR_STORAGE_KEY)) || POS_SUPERVISOR_PIN_DEFAULT;
    if (data?.ok && (legacy ? typed === expected : true)) {
      finish(true);
    } else {
      setError(data?.error ?? (data ? "PIN incorrecto" : "Sin conexión: no se pudo validar"));
      setPin("");
    }
  };

  return (
    <SupervisorContext.Provider value={{ required, setRequired, setPin, requestSupervisor, approveServedChange }}>
      {children}
      <DialogComponent
        open={open}
        onOpenChange={(o) => !o && finish(false)}
        icon={<ShieldCheck className="size-5 text-primary" />}
        title="Aprobación de supervisor"
        description={
          <>
            Se requiere autorización para: <span className="font-semibold text-foreground">{action}</span>
          </>
        }
        className="sm:max-w-sm"
        bodyClassName="space-y-2"
        footerClassName="gap-2"
        footer={
          <>
            <Button variant="outline" onClick={() => finish(false)}>
              Cancelar
            </Button>
            <Button disabled={checking || pin.length !== PIN_LENGTH} onClick={() => void confirm()}>{checking ? "Verificando…" : "Autorizar"}</Button>
          </>
        }
      >
          <PinInput
            value={pin}
            autoFocus
            disabled={checking}
            onChange={(v) => {
              setPin(v);
              setError("");
            }}
            onComplete={(v) => void confirm(v)}
          />
          {error && <p role="alert" className="text-center text-xs text-destructive">{error}</p>}
      </DialogComponent>
    </SupervisorContext.Provider>
  );
}