"use client";

import { useCallback, useEffect, useState } from "react";
import { KeyRound } from "lucide-react";
import { PinInput } from "@/components/base/pin-input";
import { swalToast } from "@/lib/swal";
import { PIN_LENGTH } from "@/lib/station/pin";

type Step = "current" | "new" | "repeat";

const TITLES: Record<Step, string> = {
  current: "Escribe tu PIN actual",
  new: "Escribe tu PIN nuevo",
  repeat: "Repítelo para confirmar",
};

/** El dueño o el supervisor cambia su propio PIN; se guarda al llenar la confirmación. */
export function MyPinCard() {
  const [info, setInfo] = useState<{ available: boolean; hasPin: boolean; needsCurrent: boolean } | null>(null);
  const [step, setStep] = useState<Step>("new");
  const [value, setValue] = useState("");
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const data = await fetch("/api/station/pin", { cache: "no-store" }).then((r) => r.json()).catch(() => null);
    if (!data?.ok) return;
    setInfo(data);
    setStep(data.needsCurrent ? "current" : "new");
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const save = async (pin: string) => {
    setSaving(true);
    const data = await fetch("/api/station/pin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pin, currentPin: current || undefined }),
    })
      .then((r) => r.json())
      .catch(() => null);
    setSaving(false);
    setValue("");
    setNext("");
    setCurrent("");
    if (data?.ok) {
      swalToast("PIN guardado");
      setError("");
    } else {
      setError(data?.error ?? "No se pudo guardar. Revisa tu conexión.");
    }
    await load();
  };

  const complete = (typed: string) => {
    setValue("");
    setError("");
    if (step === "current") {
      setCurrent(typed);
      setStep("new");
    } else if (step === "new") {
      setNext(typed);
      setStep("repeat");
    } else if (typed === next) {
      void save(typed);
    } else {
      setStep("new");
      setError("No coinciden. Empieza de nuevo con el PIN nuevo.");
    }
  };

  // Sin membresía en la empresa (p. ej. soporte) no hay PIN que cambiar.
  if (!info?.available) return null;

  return (
    <section className="mt-6 space-y-3 rounded-2xl border bg-card p-4" aria-label="Mi PIN">
      <div className="flex items-start gap-3">
        <KeyRound className="mt-0.5 size-5 shrink-0 text-primary" />
        <div>
          <h2 className="font-semibold">Mi PIN</h2>
          <p className="text-sm text-muted-foreground">
            {info.hasPin ? "Ya tienes PIN. Escribe otro para cambiarlo." : "Todavía no tienes PIN."} Son {PIN_LENGTH} números:
            con él autorizas acciones en el POS y firmas en una estación compartida. No lo compartas.
          </p>
        </div>
      </div>
      <label htmlFor="my-pin" className="block text-center text-sm font-medium">
        {TITLES[step]} <span className="text-destructive">*</span>
      </label>
      <PinInput id="my-pin" value={value} disabled={saving} invalid={Boolean(error)} onChange={setValue} onComplete={complete} />
      {error && (
        <p role="alert" className="text-center text-sm text-destructive">
          {error}
        </p>
      )}
    </section>
  );
}
