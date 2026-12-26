"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { IdCardLanyard, LogOut, UserCheck, UsersRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DialogComponent } from "@/components/ui/dialog";
import { InputGroupField } from "@/components/base/input-group-field";
import { PinInput } from "@/components/base/pin-input";
import { swalToast } from "@/lib/swal";
import { OPERATOR_TTL_MS, PIN_PATTERN } from "@/lib/station/pin";

/**
 * Estación compartida en pantalla. `<StationGate />` (montado una vez en la raíz)
 * atiende cualquier petición que exija saber quién eres: pide número y PIN y la
 * repite. `<StationBar />` solo muestra el estado en cada área de trabajo.
 */

const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

/** Las peticiones son un `fetch` normal: la estación se encarga por fuera. */
export function stationFetch(input: string, init?: RequestInit): Promise<Response> {
  return fetch(input, init);
}

interface Status {
  enabled: boolean;
  device: boolean;
  operator: { name: string } | null;
}

function useStationStatus() {
  const [status, setStatus] = useState<Status | null>(null);
  const expiry = useRef<ReturnType<typeof setTimeout> | null>(null);

  const refresh = useCallback(async () => {
    const data = await fetch("/api/station", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);
    if (!data?.ok) return;
    setStatus(data);
    if (expiry.current) clearTimeout(expiry.current);
    // La identificación caduca sola: el aviso se quita a la vez.
    if (data.operator) expiry.current = setTimeout(() => setStatus((s) => (s ? { ...s, operator: null } : s)), OPERATOR_TTL_MS);
  }, []);

  useEffect(() => {
    void refresh();
    const onAction = () => void refresh();
    listeners.add(onAction);
    return () => {
      listeners.delete(onAction);
      if (expiry.current) clearTimeout(expiry.current);
    };
  }, [refresh]);

  return { status, refresh };
}

export function StationBar({ className }: { className?: string }) {
  const { status } = useStationStatus();

  const leave = async () => {
    await fetch("/api/station/operator", { method: "DELETE" }).catch(() => undefined);
    notify();
    swalToast("Listo, la siguiente acción pedirá PIN");
  };

  if (!status?.enabled || !status.device) return null;

  return (
    <div className={`flex flex-wrap items-center gap-2 rounded-2xl border bg-card px-3 py-2 text-sm ${className ?? ""}`}>
      <UsersRound className="size-4 shrink-0 text-primary" />
      <span className="font-semibold">Estación compartida</span>
      <span className="min-w-0 flex-1 truncate text-muted-foreground">
        {status.operator ? (
          <span className="inline-flex items-center gap-1 text-foreground">
            <UserCheck className="size-4" /> {status.operator.name}
          </span>
        ) : (
          "Cada acción pide número y PIN"
        )}
      </span>
      {status.operator && (
        <Button variant="outline" size="sm" onClick={leave}>
          <LogOut className="size-4" /> Salir
        </Button>
      )}
    </div>
  );
}

export function StationGate() {
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState("");
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const waiting = useRef<((ok: boolean) => void)[]>([]);

  const finish = useCallback((ok: boolean) => {
    setOpen(false);
    waiting.current.splice(0).forEach((resolve) => resolve(ok));
  }, []);

  useEffect(() => {
    const original = window.fetch;
    let active = true;
    // Varias peticiones a la vez comparten un solo diálogo.
    const ask = () =>
      new Promise<boolean>((resolve) => {
        if (!waiting.current.length) {
          setCode("");
          setPin("");
          setError("");
          setOpen(true);
        }
        waiting.current.push(resolve);
      });
    const intercept: typeof window.fetch = async (input, init) => {
      const response = await original(input, init);
      const writes = (init?.method ?? "GET").toUpperCase() !== "GET";
      if (!active) return response;
      if (response.status !== 428) {
        if (writes && response.ok) notify();
        return response;
      }
      const data = await response.clone().json().catch(() => null);
      if (data?.code !== "operator_required" || !(await ask())) return response;
      const retry = await original(input, init);
      if (retry.ok) notify();
      return retry;
    };
    window.fetch = intercept;
    return () => {
      active = false;
      if (window.fetch === intercept) window.fetch = original;
      waiting.current.splice(0).forEach((resolve) => resolve(false));
    };
  }, []);

  const submit = async (event?: React.FormEvent, typedPin = pin) => {
    event?.preventDefault();
    if (busy) return;
    if (!code.trim() || !PIN_PATTERN.test(typedPin)) {
      setPin("");
      setError(code.trim() ? "El PIN son 4 números" : "Primero escribe tu número de empleado");
      return;
    }
    setBusy(true);
    setError("");
    const data = await fetch("/api/station/operator", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code, pin: typedPin }),
    })
      .then((r) => r.json())
      .catch(() => null);
    setBusy(false);
    if (!data?.ok) {
      setPin("");
      setError(data?.error ?? "No se pudo verificar. Revisa tu conexión.");
      return;
    }
    notify();
    finish(true);
  };

  return (
      <DialogComponent
        open={open}
        onOpenChange={(next) => !next && finish(false)}
        size="sm"
        icon={<IdCardLanyard className="size-5 text-primary" />}
        title="¿Quién eres?"
        description="Tu número de empleado y tu PIN firman esta acción."
        footer={
          <Button className="h-12 w-full" disabled={busy} onClick={() => void submit()}>
            <UserCheck className="size-4" /> {busy ? "Verificando…" : "Continuar"}
          </Button>
        }
      >
        <form onSubmit={submit} className="space-y-3">
          <InputGroupField
            label="Número de empleado"
            required
            autoFocus
            type="number"
            inputMode="numeric"
            autoComplete="off"
            placeholder="Ej. 7"
            leftIcon={<IdCardLanyard className="size-4" />}
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
          <div className="space-y-1.5">
            <label htmlFor="station-pin" className="block text-sm font-medium">
              PIN <span className="text-destructive">*</span>
            </label>
            <PinInput
              id="station-pin"
              value={pin}
              disabled={busy}
              invalid={Boolean(error)}
              onChange={(v) => {
                setPin(v);
                setError("");
              }}
              onComplete={(v) => void submit(undefined, v)}
            />
            {error && (
              <p role="alert" className="text-center text-sm text-destructive">
                {error}
              </p>
            )}
          </div>
          {/* Permite confirmar con Enter desde cualquiera de los campos. */}
          <button type="submit" className="sr-only" tabIndex={-1} aria-hidden="true">Continuar</button>
        </form>
      </DialogComponent>
  );
}
