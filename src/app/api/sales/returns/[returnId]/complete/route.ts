import { NextRequest, NextResponse } from "next/server";
import { salesGuard, salesErrorResponse } from "../../../guard";
import { completeReturn } from "@/lib/returns/server";
import { jsonResponse } from "@/lib/api-helpers";
import { stationSign } from "@/lib/station/server";

// POST /api/sales/returns/[returnId]/complete — Procesar devolución
export async function POST(req: NextRequest, { params }: { params: Promise<{ returnId: string }> }) {
  const guard = await salesGuard("sales.manage");
  if (guard instanceof NextResponse) return guard;
  const signed = await stationSign(guard, "sales.manage");
  if (signed) return signed;

  try {
    const { returnId } = await params;
    const body = await req.json().catch(() => ({}));
    const ret = await completeReturn(guard.organizationId, returnId, guard.userId, {
      refundPayments: body.refundPayments,
      cashSessionId: body.cashSessionId,
      collectPayments: Array.isArray(body.collectPayments) ? body.collectPayments : undefined,
      pointsAmount: Number(body.pointsAmount) || 0,
      creditAmount: Number(body.creditAmount) || 0,
      customerId: typeof body.customerId === "string" ? body.customerId : null,
    });
    return jsonResponse({ ok: true, return: ret });
  } catch (err) {
    return salesErrorResponse(err);
  }
}
