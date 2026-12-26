import { NextResponse } from "next/server";
import type { Session } from "next-auth";
import { prisma } from "@/lib/db";
import { verifyPassword } from "@/lib/auth/users";
import { isFullAccessRole } from "@/lib/auth/permissions";
import { permissionsForRole } from "@/lib/auth/server-permissions";
import type { PermissionKey } from "@/lib/auth/permission-keys";
import { employeeCodeCandidates, PIN_PATTERN } from "./pin";
import { countPinAttempt, resetPinAttempts, stationErrorResponse, StationError } from "./server";

export interface Actor {
  userId: string;
  name: string;
}

type Result = { actor: Actor | null } | { response: NextResponse };

async function roleAllows(organizationId: string, membership: { role: string; roleId: string | null }, permission: PermissionKey) {
  if (isFullAccessRole(membership.role)) return true;
  return (await permissionsForRole(membership.role, membership.roleId, organizationId)).includes(permission);
}

/** ¿Hay alguien que ya pueda firmar con número y PIN? */
async function hasAuthorizer(organizationId: string, permission: PermissionKey) {
  const rows = await prisma.membership.findMany({
    where: { organizationId, pinHash: { not: null }, user: { isActive: true, employees: { some: { organizationId, isActive: true } } } },
    select: { role: true, roleId: true },
    take: 100,
  });
  for (const row of rows) if (await roleAllows(organizationId, row, permission)) return true;
  return false;
}

/**
 * Pide a alguien con el permiso que firme con su número de empleado y PIN.
 * `actor: null` = nadie con ese permiso ha puesto PIN todavía: se sigue como antes, con la sesión.
 */
export async function authorizeAction(session: Session, organizationId: string, permission: PermissionKey, input: unknown): Promise<Result> {
  if (session.user.role !== "superadmin" && session.user.planDenied?.includes(permission)) {
    return { response: NextResponse.json({ ok: false, error: "Tu plan no incluye esta acción" }, { status: 403 }) };
  }
  try {
    if (!(await hasAuthorizer(organizationId, permission))) return { actor: null };
    const { code, pin } = (input ?? {}) as { code?: unknown; pin?: unknown };
    if (!code || !pin) {
      return { response: NextResponse.json({ ok: false, code: "authorization_required", error: "Necesita autorización con número de empleado y PIN" }, { status: 428 }) };
    }
    const invalid = new StationError("Número de empleado o PIN incorrecto", 401);
    const candidates = employeeCodeCandidates(String(code));
    if (!candidates.length || !PIN_PATTERN.test(String(pin))) throw invalid;
    const employee = await prisma.employee.findFirst({
      where: { organizationId, employeeCode: { in: candidates }, isActive: true, user: { isActive: true } },
      select: { userId: true, fullName: true },
    });
    const membership = employee
      ? await prisma.membership.findUnique({ where: { userId_organizationId: { userId: employee.userId, organizationId } }, select: { pinHash: true, role: true, roleId: true } })
      : null;
    if (!employee || !membership?.pinHash) throw invalid;
    await countPinAttempt(employee.userId, organizationId);
    if (!(await verifyPassword(String(pin), membership.pinHash))) throw invalid;
    await resetPinAttempts(employee.userId, organizationId);
    if (!(await roleAllows(organizationId, membership, permission))) throw new StationError(`${employee.fullName} no tiene permiso para autorizar esto`, 403);
    return { actor: { userId: employee.userId, name: employee.fullName } };
  } catch (error) {
    return { response: stationErrorResponse(error) };
  }
}
