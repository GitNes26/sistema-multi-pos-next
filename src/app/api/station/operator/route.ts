import { NextResponse } from "next/server";
import { clearOperator, identifyEmployee, stationErrorResponse } from "@/lib/station/server";
import { settingsSession } from "../../settings/guard";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const guard = await settingsSession();
  if ("response" in guard) return guard.response;
  try {
    const body = (await req.json().catch(() => ({}))) as { code?: unknown; pin?: unknown };
    const operator = await identifyEmployee(guard.organizationId, String(body.code ?? ""), String(body.pin ?? ""));
    return NextResponse.json({ ok: true, operator });
  } catch (err) {
    return stationErrorResponse(err);
  }
}

/** «Salir»: olvida al empleado identificado. */
export async function DELETE() {
  const guard = await settingsSession();
  if ("response" in guard) return guard.response;
  await clearOperator();
  return NextResponse.json({ ok: true });
}
