import { NextResponse } from "next/server";
import { requirePosSession } from "../../../helpers";
import { effectiveOrgId } from "@/lib/auth/org-context";
import { publicOrigin, ticketShareData } from "@/lib/pos/ticket-share";

// GET — Mensaje y teléfono sugerido para enviar el ticket de una venta por WhatsApp.
export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requirePosSession();
  if ("response" in guard) return guard.response;
  const organizationId = effectiveOrgId(guard.session)!;
  const { id } = await params;
  try {
    return NextResponse.json({ ok: true, ...(await ticketShareData(organizationId, "sale", id, publicOrigin(req))) });
  } catch (err) {
    return NextResponse.json({ ok: false, error: err instanceof Error ? err.message : "No se pudo preparar el mensaje" }, { status: 404 });
  }
}
