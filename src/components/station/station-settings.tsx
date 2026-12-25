"use client";

import { useCallback, useEffect, useState } from "react";
import { MonitorSmartphone, UsersRound } from "lucide-react";
import { SwitchField } from "@/components/base/switch-field";
import { swalToast } from "@/lib/swal";
import { StationBar, stationFetch } from "./station";

/** Ajuste de la estación compartida: la función (empresa) y este equipo. */
export function StationSettings() {
  const [state, setState] = useState<{ enabled: boolean; device: boolean } | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const data = await fetch("/api/station", { cache: "no-store" }).then((r) => r.json()).catch(() => null);
    if (data?.ok) setState({ enabled: data.enabled, device: data.device });
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const send = async (url: string, method: string, body: unknown, done: string) => {
    setSaving(true);
    try {
      const data = await stationFetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then((r) => r.json());
      if (!data.ok) throw new Error(data.error ?? "No se pudo guardar");
      swalToast(done);
    } catch (err) {
      swalToast(err instanceof Error ? err.message : "No se pudo guardar", "error");
    } finally {
      await load();
      setSaving(false);
    }
  };

  return (
    <section className="mt-6 space-y-3 rounded-2xl border bg-card p-4" aria-label="Estación compartida">
      <div className="flex items-start gap-3">
        <UsersRound className="mt-0.5 size-5 shrink-0 text-primary" />
        <div>
          <h2 className="font-semibold">Estación compartida</h2>
          <p className="text-sm text-muted-foreground">
            Para una pantalla que usan varias personas (cocina, tablero de servicios). El equipo se queda con una sola
            sesión y cada acción pide <strong>número de empleado y PIN</strong>, así queda registrado quién la hizo.
            Quien trabaja en su propio equipo sigue entrando con su cuenta, sin PIN.
          </p>
        </div>
      </div>
      {state && <StationBar />}
      <SwitchField
        label="Permitir estaciones compartidas"
        description="Actívalo para la empresa. Por sí solo no cambia nada: falta marcar cada equipo."
        checked={state?.enabled ?? false}
        disabled={!state || saving}
        onCheckedChange={(enabled) => void send("/api/station", "PATCH", { enabled }, enabled ? "Función activada" : "Función desactivada")}
      />
      <SwitchField
        label="Este equipo es una estación compartida"
        description="Se guarda en este navegador. Hazlo en la tableta o PC de cocina o del área de servicio."
        checked={state?.device ?? false}
        disabled={!state?.enabled || saving}
        onCheckedChange={(active) => void send("/api/station/device", "POST", { active }, active ? "Este equipo ya pide PIN" : "Este equipo ya no pide PIN")}
      />
      <p className="flex items-start gap-2 text-xs text-muted-foreground">
        <MonitorSmartphone className="mt-0.5 size-4 shrink-0" />
        Antes, ponle PIN a cada empleado en Empleados. La cuenta del equipo debe tener permiso de cocina u órdenes de
        servicio (conviene una de cajero, no la del propietario); cada empleado solo puede hacer lo que permita su rol.
      </p>
    </section>
  );
}
