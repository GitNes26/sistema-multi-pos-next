import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { startDelivery } from "@/lib/orders/server";
import { ordersGuard, ordersErrorResponse } from "../../guard";
import { stationSign } from "@/lib/station/server";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  // Iniciar la entrega es tarea del repartidor (delivery.manage), no de
  // cocina: la cocina solo opera el tablero (kds.operate).
  const guard = await ordersGuard("delivery.manage");
  if (guard instanceof NextResponse) return guard;
  const signed = await stationSign(guard, "delivery.manage");
  if (signed) return signed;
  const { id } = await params;

  try {
    const body = (await req.json()) as { notes?: string };
    const employee = await prisma.employee.findFirst({
      where: { userId: guard.userId },
      select: { id: true, fullName: true },
    });
    const detail = await startDelivery(guard.organizationId, id, {
      userId: guard.userId,
      employeeId: employee?.id ?? null,
    }, body.notes);
    if (!detail) {
      return NextResponse.json({ ok: false, error: "Pedido no encontrado" }, { status: 404 });
    }
    return NextResponse.json({ ok: true, order: detail });
  } catch (err) {
    return ordersErrorResponse(err);
  }
}
