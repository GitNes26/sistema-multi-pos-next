import { NextRequest, NextResponse } from "next/server";
import { salesGuard, salesErrorResponse } from "../../../guard";
import { rejectReturn } from "@/lib/returns/server";
import { jsonResponse } from "@/lib/api-helpers";
import { stationSign } from "@/lib/station/server";

// PUT /api/sales/returns/[returnId]/reject — Rechazar devolución
export async function PUT(req: NextRequest, { params }: { params: Promise<{ returnId: string }> }) {
  const guard = await salesGuard("sales.manage");
  if (guard instanceof NextResponse) return guard;
  const signed = await stationSign(guard, "sales.manage");
  if (signed) return signed;

  try {
    const { returnId } = await params;
    const ret = await rejectReturn(guard.organizationId, returnId);
    return jsonResponse({ ok: true, return: ret });
  } catch (err) {
    return salesErrorResponse(err);
  }
}
