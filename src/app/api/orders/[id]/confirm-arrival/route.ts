import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { confirmArrival } from "@/lib/orders/server";
import { ordersGuard, ordersErrorResponse } from "../../guard";
import { stationSign } from "@/lib/station/server";

export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  // Confirmar la llegada es tarea del repartidor (delivery.manage).
  const guard = await ordersGuard("delivery.manage");
  if (guard instanceof NextResponse) return guard;
  const signed = await stationSign(guard, "delivery.manage");
  if (signed) return signed;
  const { id } = await params;

  try {
    const employee = await prisma.employee.findFirst({
      where: { userId: guard.userId },
      select: { id: true, fullName: true },
    });
    const detail = await confirmArrival(guard.organizationId, id, {
      userId: guard.userId,
      employeeId: employee?.id ?? null,
    });
    if (!detail) {
      return NextResponse.json({ ok: false, error: "Pedido no encontrado" }, { status: 404 });
    }
    return NextResponse.json({ ok: true, order: detail });
  } catch (err) {
    return ordersErrorResponse(err);
  }
}
