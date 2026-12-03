import { NextResponse } from "next/server";
import { readTicketToken } from "@/lib/pos/ticket-share";
import { generateReturnTicketPdf, generateTicketPdf } from "@/lib/pos/ticket-pdf";

// GET — Ticket en PDF desde el enlace que recibe el cliente por WhatsApp. Público, pero el token
// va firmado (venta/devolución + empresa): no se puede adivinar ni cambiar por otro ticket.
export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const ticket = readTicketToken(token);
  if (!ticket) return NextResponse.json({ ok: false, error: "Enlace de ticket no válido" }, { status: 404 });
  try {
    const buffer =
      ticket.kind === "sale"
        ? await generateTicketPdf(ticket.organizationId, ticket.id, 80)
        : await generateReturnTicketPdf(ticket.organizationId, ticket.id, 80);
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="ticket-${ticket.id.slice(-8)}.pdf"`,
        "Cache-Control": "private, max-age=300",
        "X-Robots-Tag": "noindex",
      },
    });
  } catch {
    return NextResponse.json({ ok: false, error: "Ticket no encontrado" }, { status: 404 });
  }
}
