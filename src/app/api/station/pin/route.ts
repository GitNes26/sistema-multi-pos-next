import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { hasPermission } from "@/lib/auth/permissions";
import { isStationDevice, stationErrorResponse } from "@/lib/station/server";
import { changeOwnPin } from "@/lib/station/supervisor";
import { settingsSession } from "../../settings/guard";

export const dynamic = "force-dynamic";

/** El PIN propio es para quien administra o autoriza; el resto lo recibe desde Empleados. */
async function pinSession() {
  const guard = await settingsSession();
  if ("response" in guard) return guard;
  if (!hasPermission(guard.session, "supervisor.approve") && !hasPermission(guard.session, "settings.manage")) {
    return { response: NextResponse.json({ ok: false, error: "Sin permisos" }, { status: 403 }) };
  }
  return guard;
}

export async function GET() {
  const guard = await pinSession();
  if ("response" in guard) return guard.response;
  try {
    const [membership, device] = await Promise.all([
      prisma.membership.findUnique({
        where: { userId_organizationId: { userId: guard.session.user.id, organizationId: guard.organizationId } },
        select: { pinHash: true },
      }),
      isStationDevice(guard.organizationId),
    ]);
    // En una estación la sesión la usan varias personas: ahí se pide el PIN actual.
    return NextResponse.json({ ok: true, available: Boolean(membership), hasPin: Boolean(membership?.pinHash), needsCurrent: device && Boolean(membership?.pinHash) });
  } catch (err) {
    return stationErrorResponse(err);
  }
}

export async function POST(req: Request) {
  const guard = await pinSession();
  if ("response" in guard) return guard.response;
  try {
    const body = (await req.json().catch(() => ({}))) as { pin?: unknown; currentPin?: unknown };
    const station = await isStationDevice(guard.organizationId);
    await changeOwnPin(guard.organizationId, guard.session.user.id, String(body.pin ?? ""), station ? String(body.currentPin ?? "") : null);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return stationErrorResponse(err);
  }
}
