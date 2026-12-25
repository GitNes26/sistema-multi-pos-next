import { prisma } from "@/lib/db";
import { hashPassword, verifyPassword } from "@/lib/auth/users";
import { isFullAccessRole } from "@/lib/auth/permissions";
import { permissionsForRole } from "@/lib/auth/server-permissions";
import { PIN_PATTERN } from "./pin";
import { countPinAttempt, resetPinAttempts, StationError } from "./server";

/** ¿Este rol puede autorizar acciones de otros? Dueño, administrador o quien tenga `supervisor.approve`. */
async function canApprove(organizationId: string, membership: { role: string; roleId: string | null }) {
  if (isFullAccessRole(membership.role)) return true;
  return (await permissionsForRole(membership.role, membership.roleId, organizationId)).includes("supervisor.approve");
}

/** Supervisores de la empresa que ya pusieron su PIN. */
async function supervisorsWithPin(organizationId: string) {
  const rows = await prisma.membership.findMany({
    where: { organizationId, pinHash: { not: null }, user: { isActive: true } },
    select: { userId: true, role: true, roleId: true, pinHash: true, user: { select: { fullName: true } } },
    take: 100,
  });
  const allowed = await Promise.all(rows.map((row) => canApprove(organizationId, row)));
  return rows.filter((_, i) => allowed[i]);
}

/**
 * Autoriza con el PIN de un supervisor. `configured: false` = nadie ha puesto
 * PIN todavía y la pantalla usa la clave de siempre.
 */
export async function approveWithPin(organizationId: string, requesterId: string, pin: string) {
  const supervisors = await supervisorsWithPin(organizationId);
  if (!supervisors.length) return { configured: false as const };
  await countPinAttempt(requesterId, organizationId);
  if (PIN_PATTERN.test(pin)) {
    for (const supervisor of supervisors) {
      if (await verifyPassword(pin, supervisor.pinHash!)) {
        await resetPinAttempts(requesterId, organizationId);
        return { configured: true as const, approvedBy: supervisor.user.fullName };
      }
    }
  }
  throw new StationError("PIN incorrecto", 401);
}

/** Cambia el PIN propio. */
export async function changeOwnPin(organizationId: string, userId: string, pin: string, currentPin: string | null) {
  if (!PIN_PATTERN.test(pin)) throw new StationError("El PIN son 4 números", 400);
  const where = { userId_organizationId: { userId, organizationId } };
  const membership = await prisma.membership.findUnique({ where, select: { pinHash: true } });
  if (!membership) throw new StationError("Tu usuario no pertenece a esta empresa: no puede tener PIN aquí", 409);
  if (currentPin !== null && membership.pinHash) {
    await countPinAttempt(userId, organizationId);
    if (!(await verifyPassword(currentPin, membership.pinHash))) throw new StationError("El PIN actual no es correcto", 401);
  }
  await prisma.membership.update({ where, data: { pinHash: await hashPassword(pin), pinFailedCount: 0, pinLockedUntil: null } });
}
