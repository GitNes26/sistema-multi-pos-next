import { NextResponse } from "next/server";
import { hasPermission } from "@/lib/auth/permissions";
import { resolveOperator, setStationDevice, stationErrorResponse } from "@/lib/station/server";
import { settingsSession } from "../../settings/guard";

export const dynamic = "force-dynamic";

/** Marca (o desmarca) este navegador como estación compartida. Solo quien administra ajustes. */
export async function POST(req: Request) {
  const guard = await settingsSession();
  if ("response" in guard) return guard.response;
  if (!hasPermission(guard.session, "settings.manage")) return NextResponse.json({ ok: false, error: "Sin permisos" }, { status: 403 });
  try {
    const actor = await resolveOperator(guard.session, guard.organizationId, "settings.manage");
    if ("response" in actor) return actor.response;
    const body = (await req.json().catch(() => ({}))) as { active?: unknown };
    await setStationDevice(guard.organizationId, body.active === true);
    return NextResponse.json({ ok: true, device: body.active === true });
  } catch (err) {
    return stationErrorResponse(err);
  }
}
