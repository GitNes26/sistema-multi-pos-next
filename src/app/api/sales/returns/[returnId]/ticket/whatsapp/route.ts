import { NextRequest, NextResponse } from "next/server";
import { salesGuard, salesErrorResponse } from "../../../../guard";
import { publicOrigin, ticketShareData } from "@/lib/pos/ticket-share";

// GET — Mensaje y teléfono sugerido para enviar el ticket de una devolución por WhatsApp.
export async function GET(req: NextRequest, { params }: { params: Promise<{ returnId: string }> }) {
  const guard = await salesGuard("sales.view");
  if (guard instanceof NextResponse) return guard;
  try {
    const { returnId } = await params;
    return NextResponse.json({ ok: true, ...(await ticketShareData(guard.organizationId, "return", returnId, publicOrigin(req))) });
  } catch (err) {
    return salesErrorResponse(err);
  }
}
