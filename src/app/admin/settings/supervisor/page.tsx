import type { Metadata } from "next";
import { getServerSession } from "next-auth";
import { ShieldCheck } from "lucide-react";
import { authOptions } from "@/lib/auth/options";
import { hasPermission } from "@/lib/auth/permissions";
import { AccessDenied } from "@/components/shared/access-denied";
import { PageHeader } from "@/components/layout/page-header";
import { SupervisorForm } from "@/components/admin/settings/supervisor-form";
import { StationSettings } from "@/components/station/station-settings";
import { MyPinCard } from "@/components/station/my-pin";

export const metadata: Metadata = { title: "Aprobación de supervisor" };

// FASE 15.7 — Configuración de aprobación de supervisor.

export default async function SupervisorSettingsPage() {
  const session = await getServerSession(authOptions);
  const canManage = hasPermission(session, "settings.manage")
  // Un supervisor sin ajustes entra solo a cambiar su PIN.
  if (!canManage && !hasPermission(session, "supervisor.approve")) return <AccessDenied permission="settings.manage" />

  return (
    <div className="w-full">
      <PageHeader
        icon={<ShieldCheck className="size-5" />}
        title="Aprobación de supervisor"
        description="Elige qué acciones requieren la clave de un supervisor."
      />
      {canManage && <SupervisorForm />}
      <MyPinCard />
      {canManage && <StationSettings />}
    </div>
  );
}
