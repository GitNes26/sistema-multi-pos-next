import { NextResponse } from "next/server"
import { effectiveOrgId } from "@/lib/auth/org-context"
import { getSupervisorSettings } from "@/lib/settings/server"
import { stationErrorResponse } from "@/lib/station/server"
import { approveWithPin } from "@/lib/station/supervisor"
import { requirePosSession } from "../helpers"

export const dynamic = "force-dynamic"

// GET /api/pos/supervisor — qué acciones del POS requieren aprobación de supervisor.
export async function GET() {
  const guard = await requirePosSession()
  if ("response" in guard) return guard.response
  const organizationId = effectiveOrgId(guard.session)!
  return NextResponse.json({ ok: true, settings: await getSupervisorSettings(organizationId) })
}

// POST /api/pos/supervisor { pin } — autoriza con el PIN de un supervisor (se valida en el servidor).
export async function POST(req: Request) {
  const guard = await requirePosSession()
  if ("response" in guard) return guard.response
  try {
    const body = (await req.json().catch(() => ({}))) as { pin?: unknown }
    const result = await approveWithPin(effectiveOrgId(guard.session)!, guard.session.user.id, String(body.pin ?? ""))
    return NextResponse.json({ ok: true, ...result })
  } catch (err) {
    return stationErrorResponse(err)
  }
}
