import type { SourcePlan } from "@/lib/pos/sale-source-plan";
import { attachServicePayment } from "@/lib/payments/service-payment-server"
import type { ServicePaymentEntry } from "@/lib/payments/service-payment"
import type { $Enums, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { round2 } from "@/lib/pos/money";
import { createSale, PosError } from "@/lib/pos/server";
import type { PosSalePayload } from "@/types/pos";
import {
  assertBookingWindow,
  assertCanReschedule,
  assertWithinBusinessHours,
  getAppointmentPolicy,
  humanMinutes,
  PolicyError,
  recordAppointmentEvent,
  sweepLateAppointments,
  type PolicyOverride,
} from "./policy";

// ── Agenda / citas (services / hybrid) ──────────────────────────────────────
// Modelo: un empleado (Employee) ofrece servicios (variantes de producto sin
// inventario) vía EmployeeService; una cita (Appointment) agenda un servicio
// con un cliente en un horario del empleado; el checkout convierte la cita
// en una venta (Sale) ligada por saleId.

export const AGENDA_MODES: $Enums.BusinessMode[] = ["services", "hybrid"];

export class AgendaError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

/** Servicios agendables = variantes de productos sin control de inventario. */
export function isBookableVariant(trackInventory: boolean): boolean {
  return !trackInventory;
}

export interface AgendaService {
  variantId: string;
  productId: string;
  name: string;
  price: number;
  durationMin: number;
  isActive: boolean;
}

export interface AgendaStaff {
  id: string;
  fullName: string;
  position: string | null;
  services: AgendaService[];
}

export interface AgendaAppointment {
  id: string;
  status: $Enums.AppointmentStatus;
  startsAt: string;
  endsAt: string;
  durationMin: number;
  notes: string | null;
  saleId: string | null;
  checkedInAt: string | null;
  serviceOrder: { id: string; number: number } | null;
  rescheduleCount: number;
  station: { id: string; name: string } | null;
  asset: { id: string; label: string; reference: string | null } | null;
  customer: { id: string; fullName: string; phone: string | null } | null;
  /** null = por asignar (el cliente no pidió a nadie en particular). */
  employee: { id: string; fullName: string } | null;
  service: { variantId: string; name: string; price: number };
}

/** Personal con sus servicios asignados (empleados activos con ≥1 servicio). */
export async function getAgendaStaff(organizationId: string): Promise<AgendaStaff[]> {
  const rows = await prisma.employeeService.findMany({
    where: { organizationId },
    select: {
      id: true,
      durationMin: true,
      isActive: true,
      employee: { select: { id: true, fullName: true, position: { select: { name: true } } } },
      variant: {
        select: {
          id: true,
          price: true,
          product: { select: { id: true, name: true, trackInventory: true } },
        },
      },
    },
    orderBy: { createdAt: "asc" },
  });

  const byEmployee = new Map<string, AgendaStaff>();
  for (const r of rows) {
    if (!r.employee || !isBookableVariant(r.variant.product.trackInventory)) continue;
    let staff = byEmployee.get(r.employee.id);
    if (!staff) {
      staff = {
        id: r.employee.id,
        fullName: r.employee.fullName,
        position: r.employee.position?.name ?? null,
        services: [],
      };
      byEmployee.set(r.employee.id, staff);
    }
    staff.services.push({
      variantId: r.variant.id,
      productId: r.variant.product.id,
      name: r.variant.product.name,
      price: Number(r.variant.price),
      durationMin: r.durationMin,
      isActive: r.isActive,
    });
  }
  return [...byEmployee.values()];
}

/** Servicios agendables de la org: variantes de productos sin inventario. */
export async function getBookableServices(organizationId: string) {
  const rows = await prisma.product.findMany({
    where: {
      organizationId,
      isActive: true,
      trackInventory: false,
      variants: { some: { isActive: true } },
    },
    select: {
      id: true,
      name: true,
      variants: {
        where: { isActive: true },
        select: { id: true, name: true, price: true },
        orderBy: { createdAt: "asc" },
      },
    },
    orderBy: { name: "asc" },
  });
  return rows.flatMap((p) =>
    p.variants.map((v) => ({
      variantId: v.id,
      productId: p.id,
      name: p.name,
      variantName: v.name && v.name !== "Default" ? v.name : null,
      price: Number(v.price),
    }))
  );
}

/** Citas en el rango [from, to). */
export async function getAgendaAppointments(
  organizationId: string,
  from: Date,
  to: Date
): Promise<AgendaAppointment[]> {
  const rows = await prisma.appointment.findMany({
    where: {
      organizationId,
      startsAt: { gte: from, lt: to },
    },
    select: {
      id: true,
      status: true,
      startsAt: true,
      endsAt: true,
      durationMin: true,
      notes: true,
      saleId: true,
      checkedInAt: true,
      serviceOrder: { select: { id: true, number: true } },
      rescheduleCount: true,
      station: { select: { id: true, name: true } },
      asset: { select: { id: true, label: true, reference: true } },
      customer: { select: { id: true, fullName: true, phone: true } },
      employee: { select: { id: true, fullName: true } },
      variant: { select: { id: true, price: true, product: { select: { name: true } } } },
    },
    orderBy: { startsAt: "asc" },
  });
  return rows.map((r) => ({
    id: r.id,
    status: r.status,
    startsAt: r.startsAt.toISOString(),
    endsAt: r.endsAt.toISOString(),
    durationMin: r.durationMin,
    notes: r.notes,
    saleId: r.saleId,
    checkedInAt: r.checkedInAt?.toISOString() ?? null,
    serviceOrder: r.serviceOrder,
    rescheduleCount: r.rescheduleCount,
    station: r.station,
    asset: r.asset,
    customer: r.customer ? { id: r.customer.id, fullName: r.customer.fullName, phone: r.customer.phone } : null,
    employee: r.employee ? { id: r.employee.id, fullName: r.employee.fullName } : null,
    service: { variantId: r.variant.id, name: r.variant.product.name, price: Number(r.variant.price) },
  }));
}

/** ¿El empleado atiende el servicio? Devuelve la asignación (con duración). */
export async function findAssignment(
  organizationId: string,
  employeeId: string,
  variantId: string
) {
  return prisma.employeeService.findFirst({
    where: { organizationId, employeeId, variantId, isActive: true },
  });
}

/** Conflicto de horario: cita activa del mismo empleado en el rango. */
export async function hasTimeConflict(
  organizationId: string,
  employeeId: string,
  startsAt: Date,
  endsAt: Date,
  excludeId?: string,
  db: Prisma.TransactionClient | typeof prisma = prisma
): Promise<boolean> {
  const clash = await db.appointment.findFirst({
    where: {
      organizationId,
      employeeId,
      status: { notIn: ["cancelled", "no_show"] },
      id: excludeId ? { not: excludeId } : undefined,
      startsAt: { lt: endsAt },
      endsAt: { gt: startsAt },
    },
    select: { id: true },
  });
  return Boolean(clash);
}

/** Conflicto de lugar: otra cita activa en la misma silla/bahía en el rango. */
export async function hasStationConflict(
  organizationId: string,
  stationId: string,
  startsAt: Date,
  endsAt: Date,
  excludeId?: string,
  db: Prisma.TransactionClient | typeof prisma = prisma
): Promise<boolean> {
  const clash = await db.appointment.findFirst({
    where: {
      organizationId,
      stationId,
      status: { notIn: ["cancelled", "no_show"] },
      id: excludeId ? { not: excludeId } : undefined,
      startsAt: { lt: endsAt },
      endsAt: { gt: startsAt },
    },
    select: { id: true },
  });
  return Boolean(clash);
}

export interface AppointmentCreateInput {
  customerId: string;
  /** Opcional: sin preferencia del cliente la cita queda «por asignar» y la toma el negocio después. */
  employeeId?: string | null;
  variantId: string;
  startsAt: Date;
  durationMin?: number;
  notes?: string | null;
  stationId?: string | null;
  assetId?: string | null;
  /** Quién la registra (historial). */
  actorUserId?: string | null;
  /** Saltarse la anticipación mínima (queda registrado con su motivo). */
  override?: PolicyOverride | null;
}

/** Crea una cita validando horario del negocio, política, personal, asignación y conflicto de horario. */
export async function createAppointment(organizationId: string, input: AppointmentCreateInput) {
  const customer = await prisma.customer.findFirst({
    where: { id: input.customerId, organizationId },
    select: { id: true },
  });
  if (!customer) throw new AgendaError("Cliente no encontrado en esta organización", 404);

  if (input.assetId) {
    const asset = await prisma.customerAsset.findFirst({ where: { id: input.assetId, organizationId, customerId: input.customerId, isActive: true }, select: { id: true } });
    if (!asset) throw new AgendaError("El vehículo o ficha no pertenece a este cliente", 404);
  }
  if (input.stationId) {
    const station = await prisma.serviceStation.findFirst({ where: { id: input.stationId, organizationId, isActive: true }, select: { id: true } });
    if (!station) throw new AgendaError("Lugar de atención no encontrado", 404);
  }

  const employeeId = input.employeeId || null;
  let defaultDuration = 30;
  if (employeeId) {
    const employee = await prisma.employee.findFirst({
      where: { id: employeeId, organizationId, isActive: true },
      select: { id: true },
    });
    if (!employee) throw new AgendaError("Empleado no encontrado", 404);

    const assignment = await findAssignment(organizationId, employeeId, input.variantId);
    if (!assignment) throw new AgendaError("Este empleado no atiende el servicio seleccionado", 409);
    defaultDuration = assignment.durationMin;
  } else {
    // Sin empleado: el servicio debe existir y ser agendable; la duración sale de lo que tarda quien lo presta.
    const variant = await prisma.productVariant.findFirst({
      where: { id: input.variantId, organizationId, isActive: true, product: { isActive: true, trackInventory: false } },
      select: { id: true },
    });
    if (!variant) throw new AgendaError("Servicio no encontrado", 404);
    const offered = await prisma.employeeService.findFirst({
      where: { organizationId, variantId: input.variantId, isActive: true, employee: { isActive: true } },
      orderBy: { durationMin: "asc" },
      select: { durationMin: true },
    });
    if (offered) defaultDuration = offered.durationMin;
  }

  const durationMin = input.durationMin && input.durationMin > 0 ? input.durationMin : defaultDuration;
  const endsAt = new Date(input.startsAt.getTime() + durationMin * 60000);

  const location = await prisma.location.findFirst({
    where: { organizationId },
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });

  const policy = await getAppointmentPolicy(organizationId);
  assertBookingWindow(policy, input.startsAt, input.override);
  await assertWithinBusinessHours(organizationId, location?.id ?? null, input.startsAt, endsAt, policy);

  try {
    return await prisma.$transaction(async (tx) => {
      if (employeeId && (await hasTimeConflict(organizationId, employeeId, input.startsAt, endsAt, undefined, tx))) {
        throw new AgendaError("El empleado ya tiene una cita en ese horario", 409);
      }
      if (input.stationId && (await hasStationConflict(organizationId, input.stationId, input.startsAt, endsAt, undefined, tx))) {
        throw new AgendaError("Ese lugar de atención ya está ocupado en ese horario", 409);
      }
      const created = await tx.appointment.create({
        data: {
          organizationId,
          locationId: location?.id ?? null,
          customerId: input.customerId,
          employeeId,
          variantId: input.variantId,
          status: "pending",
          startsAt: input.startsAt,
          endsAt,
          durationMin,
          stationId: input.stationId || null,
          assetId: input.assetId || null,
          notes: input.notes?.trim() ? input.notes.trim() : null,
        },
      });
      await recordAppointmentEvent(tx, {
        organizationId,
        appointmentId: created.id,
        type: input.override ? "override" : "created",
        toStartsAt: input.startsAt,
        toStatus: "pending",
        actorUserId: input.actorUserId,
        reason: input.override?.reason ?? null,
      });
      return created;
    }, { isolationLevel: "Serializable" });
  } catch (err) {
    if (err instanceof AgendaError || err instanceof PolicyError) throw err;
    if ((err as { code?: string })?.code === "P2034") {
      throw new AgendaError("El empleado ya tiene una cita en ese horario", 409);
    }
    throw err;
  }
}

export async function updateAppointment(
  organizationId: string,
  id: string,
  changes: {
    status?: $Enums.AppointmentStatus;
    startsAt?: Date;
    durationMin?: number;
    notes?: string | null;
    stationId?: string | null;
    /** Asigna (o cambia) a quien atiende; se valida que preste el servicio y esté libre. */
    employeeId?: string;
    /** Quién hace el cambio (historial). */
    actorUserId?: string | null;
    /** Saltarse el tiempo mínimo o el límite de reagendas (queda registrado con su motivo). */
    override?: PolicyOverride | null;
  }
) {
  if (changes.status === "completed") {
    throw new AgendaError("Usa el cobro para completar la cita", 400);
  }
  if (changes.startsAt && Number.isNaN(changes.startsAt.getTime())) {
    throw new AgendaError("Horario inválido", 400);
  }
  if (changes.durationMin !== undefined && (!Number.isInteger(changes.durationMin) || changes.durationMin < 5 || changes.durationMin > 480)) {
    throw new AgendaError("Duración inválida (5–480 min)", 400);
  }

  const policy = await getAppointmentPolicy(organizationId);
  try {
    return await prisma.$transaction(async (tx) => {
      const appointment = await tx.appointment.findFirst({ where: { id, organizationId } });
      if (!appointment) throw new AgendaError("Cita no encontrada", 404);

      const terminal = appointment.status === "completed" || appointment.status === "cancelled" || appointment.status === "no_show";
      if (changes.status && terminal && changes.status !== appointment.status) {
        throw new AgendaError("La cita ya está cerrada y no puede cambiar de estado", 409);
      }
      const startsAt = changes.startsAt ?? appointment.startsAt;
      const durationMin = changes.durationMin ?? appointment.durationMin;
      const endsAt = new Date(startsAt.getTime() + durationMin * 60000);
      const rescheduled = startsAt.getTime() !== appointment.startsAt.getTime() || durationMin !== appointment.durationMin;
      const moved = startsAt.getTime() !== appointment.startsAt.getTime();
      const assigning = changes.employeeId !== undefined && changes.employeeId !== appointment.employeeId;
      let assignedName: string | null = null;
      if (assigning) {
        if (terminal) throw new AgendaError("No se puede asignar personal a una cita cerrada", 409);
        const person = await tx.employee.findFirst({ where: { id: changes.employeeId, organizationId, isActive: true }, select: { id: true, fullName: true } });
        if (!person) throw new AgendaError("Empleado no encontrado", 404);
        const offered = await tx.employeeService.findFirst({ where: { organizationId, employeeId: person.id, variantId: appointment.variantId, isActive: true }, select: { id: true } });
        if (!offered) throw new AgendaError("Este empleado no atiende el servicio de la cita", 409);
        assignedName = person.fullName;
      }
      const effectiveEmployeeId = assigning ? changes.employeeId! : appointment.employeeId;
      if (rescheduled || assigning) {
        if (terminal) throw new AgendaError("No se puede reprogramar una cita cerrada", 409);
        if (moved) {
          // Reagendar: tiempo mínimo antes de la cita, límite de reagendas y horario del negocio.
          assertCanReschedule(policy, appointment, changes.override);
          assertBookingWindow(policy, startsAt, changes.override);
          await assertWithinBusinessHours(organizationId, appointment.locationId, startsAt, endsAt, policy, tx);
        }
        if (effectiveEmployeeId && (await hasTimeConflict(organizationId, effectiveEmployeeId, startsAt, endsAt, id, tx))) {
          throw new AgendaError("El empleado ya tiene una cita en ese horario", 409);
        }
        if (appointment.stationId && (await hasStationConflict(organizationId, appointment.stationId, startsAt, endsAt, id, tx))) {
          throw new AgendaError("Ese lugar de atención ya está ocupado en ese horario", 409);
        }
      }

      const updated = await tx.appointment.updateMany({
        where: { id, organizationId, status: appointment.status, updatedAt: appointment.updatedAt },
        data: {
          status: changes.status ?? appointment.status,
          startsAt,
          endsAt,
          durationMin,
          notes: changes.notes !== undefined ? (changes.notes?.trim() || null) : appointment.notes,
          ...(assigning ? { employeeId: effectiveEmployeeId } : {}),
          ...(moved ? { rescheduleCount: { increment: 1 } } : {}),
        },
      });
      if (updated.count !== 1) throw new AgendaError("La cita cambió mientras se actualizaba", 409);
      const nextStatus = changes.status ?? appointment.status;
      if (moved) {
        await recordAppointmentEvent(tx, {
          organizationId,
          appointmentId: id,
          type: "rescheduled",
          fromStartsAt: appointment.startsAt,
          toStartsAt: startsAt,
          actorUserId: changes.actorUserId,
          reason: changes.override?.reason ?? null,
        });
      }
      if (assigning) {
        await recordAppointmentEvent(tx, {
          organizationId,
          appointmentId: id,
          type: "assigned",
          actorUserId: changes.actorUserId,
          reason: assignedName,
        });
      }
      if (nextStatus !== appointment.status) {
        await recordAppointmentEvent(tx, {
          organizationId,
          appointmentId: id,
          type: "status",
          fromStatus: appointment.status,
          toStatus: nextStatus,
          actorUserId: changes.actorUserId,
        });
      }
      return tx.appointment.findUniqueOrThrow({
        where: { id },
        select: { id: true, status: true, startsAt: true, endsAt: true, durationMin: true, notes: true },
      });
    }, { isolationLevel: "Serializable" });
  } catch (err) {
    if (err instanceof AgendaError || err instanceof PolicyError) throw err;
    if ((err as { code?: string })?.code === "P2034") throw new AgendaError("La cita cambió mientras se actualizaba", 409);
    throw err;
  }
}

/** Cambia el servicio de una cita abierta: recalcula su duración y revisa que siga libre el horario. */
export async function changeAppointmentService(organizationId: string, appointmentId: string, variantId: string, actor: { userId: string; name: string }) {
  try {
    await prisma.$transaction(async (tx) => {
      const appointment = await tx.appointment.findFirst({
        where: { id: appointmentId, organizationId },
        select: { id: true, status: true, saleId: true, variantId: true, employeeId: true, stationId: true, startsAt: true, durationMin: true, updatedAt: true, serviceOrder: { select: { number: true } }, variant: { select: { product: { select: { name: true } } } } },
      });
      if (!appointment) throw new AgendaError("Cita no encontrada", 404);
      if (appointment.saleId || !["pending", "confirmed"].includes(appointment.status)) throw new AgendaError("La cita ya está cerrada", 409);
      if (appointment.serviceOrder) throw new AgendaError(`Esta cita ya es la orden #${appointment.serviceOrder.number}: cambia los servicios ahí`, 409);
      if (appointment.variantId === variantId) throw new AgendaError("Elige un servicio distinto", 400);
      const variant = await tx.productVariant.findFirst({
        where: { id: variantId, organizationId, isActive: true, product: { isActive: true, trackInventory: false } },
        select: { product: { select: { name: true } } },
      });
      if (!variant) throw new AgendaError("Servicio no encontrado", 404);
      let durationMin = appointment.durationMin;
      if (appointment.employeeId) {
        const assignment = await tx.employeeService.findFirst({ where: { organizationId, employeeId: appointment.employeeId, variantId, isActive: true }, select: { durationMin: true } });
        if (!assignment) throw new AgendaError("Quien atiende la cita no presta ese servicio: cambia primero el personal", 409);
        durationMin = assignment.durationMin;
      } else {
        const offered = await tx.employeeService.findFirst({ where: { organizationId, variantId, isActive: true, employee: { isActive: true } }, orderBy: { durationMin: "asc" }, select: { durationMin: true } });
        if (offered) durationMin = offered.durationMin;
      }
      const endsAt = new Date(appointment.startsAt.getTime() + durationMin * 60000);
      if (appointment.employeeId && (await hasTimeConflict(organizationId, appointment.employeeId, appointment.startsAt, endsAt, appointmentId, tx))) {
        throw new AgendaError("Con ese servicio se encima con otra cita del personal", 409);
      }
      if (appointment.stationId && (await hasStationConflict(organizationId, appointment.stationId, appointment.startsAt, endsAt, appointmentId, tx))) {
        throw new AgendaError("Con ese servicio se encima con otra cita en ese lugar", 409);
      }
      const updated = await tx.appointment.updateMany({
        where: { id: appointmentId, organizationId, saleId: null, updatedAt: appointment.updatedAt },
        data: { variantId, durationMin, endsAt },
      });
      if (updated.count !== 1) throw new AgendaError("La cita cambió mientras se actualizaba", 409);
      await recordAppointmentEvent(tx, {
        organizationId,
        appointmentId,
        type: "service",
        actorUserId: actor.userId,
        reason: `${appointment.variant.product.name} → ${variant.product.name} · Autorizó ${actor.name}`,
      });
    }, { isolationLevel: "Serializable" });
  } catch (err) {
    if ((err as { code?: string })?.code === "P2034") throw new AgendaError("La cita cambió mientras se actualizaba", 409);
    throw err;
  }
}

/** Qué se cobra de una cita y cómo queda pagada (lo usan la agenda y el POS). */
export async function appointmentSalePlan(organizationId: string, appointmentId: string): Promise<SourcePlan> {
  const appointment = await prisma.appointment.findFirst({
    where: { id: appointmentId, organizationId },
    select: {
      id: true,
      status: true,
      customerId: true,
      locationId: true,
      notes: true,
      serviceOrder: { select: { number: true } },
      variant: {
        select: {
          id: true,
          productId: true,
          price: true,
          product: { select: { name: true, taxRate: true, trackInventory: true } },
        },
      },
    },
  });
  if (!appointment) throw new AgendaError("Cita no encontrada", 404);
  if (appointment.status === "completed") throw new AgendaError("La cita ya fue cobrada", 409);
  if (appointment.serviceOrder) throw new AgendaError(`Esta cita ya es la orden #${appointment.serviceOrder.number}: cóbrala desde la orden de servicio`, 409);
  if (appointment.status === "cancelled") throw new AgendaError("No se puede cobrar una cita cancelada", 409);
  if (appointment.status === "no_show") {
    throw new AgendaError("La cita se marcó como «No asistió» (pasó la tolerancia sin registrar la llegada). Usa «Llegó» con un motivo para recibirla y luego cóbrala.", 409);
  }

  const price = Number(appointment.variant.price);
  const taxRate = Number(appointment.variant.product.taxRate);
  const subtotal = round2(price);
  const tax = round2(subtotal * taxRate);
  const total = round2(subtotal + tax);

  return {
    label: `Cita · ${appointment.variant.product.name}`,
    customerId: appointment.customerId,
    locationId: appointment.locationId,
    items: [
      {
        productId: appointment.variant.productId,
        variantId: appointment.variant.id,
        productType: "standard",
        productName: appointment.variant.product.name,
        variantName: null,
        quantity: 1,
        unitId: null,
        unitPrice: price,
        totalPrice: subtotal,
        discount: 0,
        taxRate,
        lineTotal: subtotal,
        trackInventory: appointment.variant.product.trackInventory,
        notes: appointment.notes ?? undefined,
        extraPrice: 0,
      },
    ],
    subtotal,
    discount: 0,
    discountLabel: "",
    tax,
    total,
    async claim(userId) {
      const claimed = await prisma.appointment.updateMany({
        where: { id: appointment.id, organizationId, status: { in: ["pending", "confirmed"] } },
        data: { status: "completed" },
      });
      if (claimed.count !== 1) throw new AgendaError("La cita ya fue cobrada o cambió de estado", 409);

      // Cobrar implica que el cliente está presente: si nadie pulsó «Llegó», se registra aquí (dentro de la tolerancia).
      const arrival = await prisma.appointment.updateMany({ where: { id: appointment.id, organizationId, checkedInAt: null }, data: { checkedInAt: new Date() } });
      if (arrival.count === 1) {
        await recordAppointmentEvent(prisma, { organizationId, appointmentId: appointment.id, type: "checked_in", toStatus: "completed", actorUserId: userId, reason: "Registrada al cobrar" });
      }
    },
    async release() {
      await prisma.appointment.updateMany({
        where: { id: appointment.id, organizationId, status: "completed", saleId: null },
        data: { status: appointment.status },
      });
    },
    async finish(sale, userId) {
      await prisma.appointment.updateMany({
        where: { id: appointment.id, organizationId, status: "completed", saleId: null },
        data: { status: "completed", saleId: sale.id },
      });
      await recordAppointmentEvent(prisma, {
        organizationId,
        appointmentId: appointment.id,
        type: "status",
        fromStatus: appointment.status,
        toStatus: "completed",
        actorUserId: userId,
        reason: `Cobrada · venta ${sale.saleNumber}`,
      });
    },
  };
}

/** Cobra la cita: crea la venta del servicio y la liga (checkout). */
export async function checkoutAppointment(
  organizationId: string,
  appointmentId: string,
  /** `null` = solo cotizar: devuelve el total sin cobrar. */
  entries: ServicePaymentEntry[] | null,
  ctx: { userId: string; employeeId: string | null },
  tip = 0
) {
  const plan = await appointmentSalePlan(organizationId, appointmentId);
  const { total } = plan;
  if (!entries) return { total, customerId: plan.customerId, locationId: plan.locationId };

  // Reclamar el cobro antes de crear la venta para que dos solicitudes
  // concurrentes no generen ventas duplicadas.
  await plan.claim(ctx.userId);

  const payload: PosSalePayload = {
    items: plan.items,
    customerId: plan.customerId ?? undefined,
    subtotal: plan.subtotal,
    discount: 0,
    tax: plan.tax,
    total,
    changeGiven: 0,
    pointsEarned: plan.customerId ? total : 0,
    pointsRedeemed: 0,
    pointsRedeemedValue: 0,
    payments: [],
    discounts: [],
  };

  const locationId = plan.locationId ?? (await resolveAgendaLocation(organizationId));
  let sale;
  let paid;
  try {
    paid = await attachServicePayment(payload, entries, { organizationId, locationId, userId: ctx.userId }, tip);
    sale = await createSale(organizationId, locationId, payload, ctx);
  } catch (err) {
    await plan.release();
    if (err instanceof PosError) throw new AgendaError(err.message, err.status);
    throw err;
  }

  await plan.finish(sale, ctx.userId);
  return { saleId: sale.id, saleNumber: sale.saleNumber, locationName: sale.locationName, total, ...paid };
}

async function resolveAgendaLocation(organizationId: string): Promise<string> {
  const loc = await prisma.location.findFirst({
    where: { organizationId },
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });
  if (!loc) throw new AgendaError("Sin sucursal configurada", 400);
  return loc.id;
}

/** Reemplaza las asignaciones de servicio de los empleados indicados. */
export async function syncEmployeeServices(
  organizationId: string,
  assignments: { employeeId: string; variantId: string; durationMin: number; isActive: boolean }[]
) {
  if (!assignments.length) return { count: 0 };
  const employeeIds = [...new Set(assignments.map((a) => a.employeeId))];

  const employees = await prisma.employee.findMany({
    where: { id: { in: employeeIds }, organizationId },
    select: { id: true },
  });
  if (employees.length !== employeeIds.length) {
    throw new AgendaError("Empleado no válido para esta organización", 404);
  }
  for (const a of assignments) {
    const variant = await prisma.productVariant.findFirst({
      where: { id: a.variantId, organizationId },
      select: { id: true, product: { select: { trackInventory: true } } },
    });
    if (!variant) throw new AgendaError("Servicio no válido para esta organización", 404);
    if (!isBookableVariant(variant.product.trackInventory)) {
      throw new AgendaError("Solo los productos sin inventario son servicios agendables", 400);
    }
    if (!a.durationMin || a.durationMin < 5 || a.durationMin > 480) {
      throw new AgendaError("Duración inválida (5–480 min)", 400);
    }
  }

  await prisma.employeeService.deleteMany({
    where: { organizationId, employeeId: { in: employeeIds } },
  });
  const created = await prisma.employeeService.createMany({
    data: assignments.map((a) => ({
      organizationId,
      employeeId: a.employeeId,
      variantId: a.variantId,
      durationMin: a.durationMin,
      isActive: a.isActive,
    })),
  });
  return { count: created.count };
}

/**
 * «Llegó»: el cliente se presentó. Debe ser antes de que termine la tolerancia; pasada, la cita ya se perdió
 * (solo quien administra puede recibirlo con un motivo, y queda en el historial).
 */
export async function checkInAppointment(organizationId: string, id: string, opts: { actorUserId?: string | null; override?: PolicyOverride | null }) {
  const appointment = await prisma.appointment.findFirst({ where: { id, organizationId } });
  if (!appointment) throw new AgendaError("Cita no encontrada", 404);
  if (appointment.checkedInAt) throw new AgendaError("El cliente ya fue registrado como llegado", 409);
  if (appointment.status === "completed" || appointment.status === "cancelled") {
    throw new AgendaError("La cita ya está cerrada", 409);
  }
  const policy = await getAppointmentPolicy(organizationId);
  const limit = appointment.startsAt.getTime() + policy.toleranceMinutes * 60_000;
  const late = Date.now() > limit;
  if (late && !opts.override) {
    throw new PolicyError(`Pasó la tolerancia de ${humanMinutes(policy.toleranceMinutes)}: la cita se perdió.`, "tolerance");
  }
  const claimed = await prisma.appointment.updateMany({
    where: { id, organizationId, checkedInAt: null, status: { in: ["pending", "confirmed", "no_show"] } },
    data: { checkedInAt: new Date(), status: "confirmed" },
  });
  if (claimed.count !== 1) throw new AgendaError("La cita cambió mientras se registraba la llegada", 409);
  await recordAppointmentEvent(prisma, {
    organizationId,
    appointmentId: id,
    type: late ? "override" : "checked_in",
    fromStatus: appointment.status,
    toStatus: "confirmed",
    actorUserId: opts.actorUserId,
    reason: late ? (opts.override?.reason ?? null) : null,
  });
  return { checkedInAt: new Date().toISOString() };
}

export { sweepLateAppointments };
