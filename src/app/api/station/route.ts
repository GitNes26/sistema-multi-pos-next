import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { hasPermission } from "@/lib/auth/permissions";
import { resolveOperator, stationErrorResponse, stationStatus } from "@/lib/station/server";
import { settingsSession } from "../settings/guard";

export const dynamic = "force-dynamic";

/** Estado de la estación compartida en este equipo. */
export async function GET() {
  const guard = await settingsSession();
  if ("response" in guard) return guard.response;
  try {
    return NextResponse.json({
      ok: true,
      ...(await stationStatus(guard.organizationId)),
      canManage: hasPermission(guard.session, "settings.manage"),
    });
  } catch (err) {
    return stationErrorResponse(err);
  }
}

/** Activa o desactiva la función para la empresa. */
export async function PATCH(req: Request) {
  const guard = await settingsSession();
  if ("response" in guard) return guard.response;
  if (!hasPermission(guard.session, "settings.manage")) return NextResponse.json({ ok: false, error: "Sin permisos" }, { status: 403 });
  try {
    const actor = await resolveOperator(guard.session, guard.organizationId, "settings.manage");
    if ("response" in actor) return actor.response;
    const body = (await req.json().catch(() => ({}))) as { enabled?: unknown };
    if (typeof body.enabled !== "boolean") return NextResponse.json({ ok: false, error: "Dato inválido" }, { status: 400 });
    await prisma.organization.update({ where: { id: guard.organizationId }, data: { stationModeEnabled: body.enabled } });
    return NextResponse.json({ ok: true, enabled: body.enabled });
  } catch (err) {
    return stationErrorResponse(err);
  }
}
