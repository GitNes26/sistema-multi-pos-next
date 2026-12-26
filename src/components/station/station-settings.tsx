"use client";

import { useCallback, useEffect, useState } from "react";
import { MonitorSmartphone, UsersRound } from "lucide-react";
import { SwitchField } from "@/components/base/switch-field";
import { swalToast } from "@/lib/swal";
import { stationFetch } from "./station";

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
            Para un equipo que usan varias personas (caja, cocina, mostrador o área de servicio). Se queda con una sola
            sesión y, al guardar algo, pide <strong>número de empleado y PIN</strong>: así queda registrado quién lo hizo.
          </p>
        </div>
      </div>
      <dl className="space-y-2 rounded-xl border bg-muted/30 p-3 text-sm">
        <div>
          <dt className="font-semibold">¿Cómo se activa?</dt>
          <dd className="text-muted-foreground">
            Son dos interruptores: el primero vale para <strong>toda la empresa</strong> y el segundo solo para
            <strong> este equipo y navegador</strong>. No es por sucursal: marca cada equipo compartido, esté donde esté.
          </dd>
        </div>
        <div>
          <dt className="font-semibold">¿Cuándo pide PIN?</dt>
          <dd className="text-muted-foreground">
            En un equipo marcado: al cobrar, abrir o cerrar caja y enviar a cocina; al mover pedidos, órdenes, citas y
            rentas; al mover inventario y al hacer devoluciones. Consultar y armar el ticket no lo pide, y se recuerda
            30 segundos.
          </dd>
        </div>
        <div>
          <dt className="font-semibold">¿Qué puede hacer cada quien?</dt>
          <dd className="text-muted-foreground">
            Solo lo que permitan <strong>a la vez</strong> su rol y la cuenta abierta en el equipo. Las autorizaciones de
            supervisor se siguen pidiendo aparte.
          </dd>
        </div>
        <div>
          <dt className="font-semibold">¿Y quien tiene su propio equipo?</dt>
          <dd className="text-muted-foreground">Entra con su cuenta, como siempre, sin PIN.</dd>
        </div>
      </dl>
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
        Pasos: 1) ponle PIN a cada persona en Empleados; 2) activa la función; 3) en el equipo compartido, entra como
        administrador y márcalo; 4) cierra sesión y entra con la cuenta del equipo (conviene un cajero o gerente, no el
        propietario).
      </p>
    </section>
  );
}
