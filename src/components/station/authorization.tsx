"use client";

import { useRef, useState } from "react";
import { IdCardLanyard, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DialogComponent } from "@/components/ui/dialog";
import { InputGroupField } from "@/components/base/input-group-field";
import { PinInput } from "@/components/base/pin-input";
import { PIN_PATTERN } from "@/lib/station/pin";
import { stationFetch } from "./station";

interface Pending {
  url: string;
  method: string;
  body: Record<string, unknown>;
  action: string;
  resolve: (response: Response | null) => void;
}

/**
 * Envía una acción y, si el servidor exige autorización, pide número de empleado y PIN.
 * Devuelve `null` si se cerró sin autorizar. `dialog` debe renderizarse.
 */
export function useAuthorization() {
  const [pending, setPending] = useState<Pending | null>(null);
  const [code, setCode] = useState("");
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const busy = useRef(false);

  const send = (url: string, method: string, body: Record<string, unknown>) =>
    stationFetch(url, { method, credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

  const authorizedFetch = async (url: string, method: string, body: Record<string, unknown>, action: string) => {
    const response = await send(url, method, body);
    const needs = response.status === 428 && (await response.clone().json().catch(() => null))?.code === "authorization_required";
    if (!needs) return response;
    setCode("");
    setPin("");
    setError("");
    return new Promise<Response | null>((resolve) => setPending({ url, method, body, action, resolve }));
  };

  const finish = (response: Response | null) => {
    pending?.resolve(response);
    setPending(null);
  };

  const submit = async (typedPin = pin) => {
    if (!pending || busy.current) return;
    if (!code.trim() || !PIN_PATTERN.test(typedPin)) {
      setPin("");
      setError(code.trim() ? "El PIN son 4 números" : "Primero escribe tu número de empleado");
      return;
    }
    busy.current = true;
    try {
      const response = await send(pending.url, pending.method, { ...pending.body, authorization: { code, pin: typedPin } });
      // Número, PIN o permiso equivocados: se queda abierto para corregir.
      if ([401, 403, 429].includes(response.status)) {
        const data = await response.clone().json().catch(() => null);
        setError(data?.error ?? "No se pudo autorizar");
        setPin("");
        return;
      }
      finish(response);
    } catch {
      setError("Sin conexión: inténtalo de nuevo");
      setPin("");
    } finally {
      busy.current = false;
    }
  };

  const dialog = (
    <DialogComponent
      open={Boolean(pending)}
      onOpenChange={(open) => !open && finish(null)}
      icon={<ShieldCheck className="size-5 text-primary" />}
      title="Autorización"
      description={pending ? `${pending.action}: firma con tu número de empleado y PIN.` : ""}
      className="sm:max-w-sm"
      bodyClassName="space-y-4"
      footer={
        <>
          <Button variant="ghost" onClick={() => finish(null)}>
            Cancelar
          </Button>
          <Button onClick={() => void submit()}>Autorizar</Button>
        </>
      }
    >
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
        <label htmlFor="authorization-pin" className="block text-sm font-medium">
          PIN <span className="text-destructive">*</span>
        </label>
        <PinInput
          id="authorization-pin"
          value={pin}
          invalid={Boolean(error)}
          onChange={(v) => {
            setPin(v);
            setError("");
          }}
          onComplete={(v) => void submit(v)}
        />
        {error && (
          <p role="alert" className="text-center text-sm text-destructive">
            {error}
          </p>
        )}
      </div>
    </DialogComponent>
  );

  return { authorizedFetch, dialog };
}
