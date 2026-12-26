import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getServerSession, type Session } from "next-auth";
import { prisma } from "@/lib/db";
import { verifyPassword } from "@/lib/auth/users";
import { authOptions } from "@/lib/auth/options";
import { effectiveOrgId } from "@/lib/auth/org-context";
import { hasPermission, isFullAccessRole } from "@/lib/auth/permissions";
import { permissionsForRole } from "@/lib/auth/server-permissions";
import type { PermissionKey } from "@/lib/auth/permission-keys";
import { employeeCodeCandidates, OPERATOR_TTL_MS, PIN_LOCK_MS, PIN_MAX_ATTEMPTS, PIN_PATTERN, narrowAccess } from "./pin";

/**
 * Estación compartida. La sesión del navegador es la de la estación; en los
 * equipos marcados, cada acción la firma además un empleado con número y PIN.
 * Sus permisos se suman como LÍMITE: hace falta que los tengan la estación y él.
 */

const DEVICE_COOKIE = "mpos_station";
const OPERATOR_COOKIE = "mpos_operator";
const DEVICE_MAX_AGE = 60 * 60 * 24 * 365;

export class StationError extends Error {
  constructor(message: string, public status = 400, public code?: string) {
    super(message);
  }
}

function sign(payload: string): string {
  const secret = process.env.NEXTAUTH_SECRET;
  if (!secret) throw new StationError("Falta configurar la clave de sesión del servidor", 500);
  return createHmac("sha256", secret).update(`station:${payload}`).digest("base64url");
}

function seal(data: Record<string, unknown>): string {
  const payload = Buffer.from(JSON.stringify(data)).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

function unseal<T>(value: string | undefined): T | null {
  if (!value) return null;
  const [payload, signature] = value.split(".");
  if (!payload || !signature) return null;
  const expected = sign(payload);
  if (signature.length !== expected.length || !timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) return null;
  try {
    return JSON.parse(Buffer.from(payload, "base64url").toString()) as T;
  } catch {
    return null;
  }
}

const cookieOptions = (maxAge: number) => ({
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production" && (process.env.NEXTAUTH_URL ?? "").startsWith("https"),
  path: "/",
  maxAge,
});

export async function isStationDevice(organizationId: string): Promise<boolean> {
  const jar = await cookies();
  return unseal<{ org: string }>(jar.get(DEVICE_COOKIE)?.value)?.org === organizationId;
}

export async function setStationDevice(organizationId: string, active: boolean): Promise<void> {
  const jar = await cookies();
  if (active) jar.set(DEVICE_COOKIE, seal({ org: organizationId }), cookieOptions(DEVICE_MAX_AGE));
  else jar.delete(DEVICE_COOKIE);
  jar.delete(OPERATOR_COOKIE);
}

export async function clearOperator(): Promise<void> {
  (await cookies()).delete(OPERATOR_COOKIE);
}

async function rememberOperator(organizationId: string, employeeId: string): Promise<void> {
  (await cookies()).set(
    OPERATOR_COOKIE,
    seal({ org: organizationId, emp: employeeId, exp: Date.now() + OPERATOR_TTL_MS }),
    cookieOptions(Math.ceil(OPERATOR_TTL_MS / 1000))
  );
}

async function rememberedEmployeeId(organizationId: string): Promise<string | null> {
  const jar = await cookies();
  const data = unseal<{ org: string; emp: string; exp: number }>(jar.get(OPERATOR_COOKIE)?.value);
  return data && data.org === organizationId && data.exp > Date.now() ? data.emp : null;
}

export interface StationOperator {
  userId: string;
  employeeId: string | null;
  name: string | null;
  /** Rol y permisos del empleado (solo en una estación). */
  access?: Access;
}

interface Access {
  role: string;
  permissions: PermissionKey[];
}

async function loadEmployee(organizationId: string, employeeId: string) {
  return prisma.employee.findFirst({
    where: { id: employeeId, organizationId, isActive: true, user: { isActive: true } },
    select: {
      id: true,
      userId: true,
      fullName: true,
      user: { select: { memberships: { where: { organizationId }, select: { role: true, roleId: true } } } },
    },
  });
}

async function employeeAccess(organizationId: string, membership: { role: string; roleId: string | null } | undefined): Promise<Access | null> {
  if (!membership) return null;
  return { role: membership.role, permissions: await permissionsForRole(membership.role, membership.roleId, organizationId) };
}

const can = (access: Access, permission: PermissionKey, planDenied: PermissionKey[]) =>
  hasPermission({ user: { ...access, planDenied } } as unknown as Session, permission);

/**
 * Compara un intento de PIN contra un bloqueo por intentos. El intento se cuenta
 * ANTES de comparar: así varias peticiones a la vez no se saltan el límite.
 */
export async function countPinAttempt(userId: string, organizationId: string): Promise<void> {
  const where = { userId, organizationId };
  const row = await prisma.membership.findUnique({ where: { userId_organizationId: where }, select: { pinLockedUntil: true } });
  if (!row) return;
  if (row.pinLockedUntil && row.pinLockedUntil > new Date()) throw new StationError("Demasiados intentos. Espera unos minutos.", 429);
  const counted = await prisma.membership.update({ where: { userId_organizationId: where }, data: { pinFailedCount: { increment: 1 } }, select: { pinFailedCount: true } });
  if (counted.pinFailedCount > PIN_MAX_ATTEMPTS) {
    await prisma.membership.update({ where: { userId_organizationId: where }, data: { pinFailedCount: 0, pinLockedUntil: new Date(Date.now() + PIN_LOCK_MS) } });
    throw new StationError("Demasiados intentos. Espera unos minutos.", 429);
  }
}

export async function resetPinAttempts(userId: string, organizationId: string): Promise<void> {
  await prisma.membership.updateMany({ where: { userId, organizationId }, data: { pinFailedCount: 0, pinLockedUntil: null } });
}

/** Verifica número y PIN; bloquea unos minutos tras varios intentos fallidos. */
export async function identifyEmployee(organizationId: string, code: string, pin: string) {
  const invalid = new StationError("Número de empleado o PIN incorrecto", 401);
  const candidates = employeeCodeCandidates(code);
  if (!candidates.length || !PIN_PATTERN.test(pin)) throw invalid;

  const employee = await prisma.employee.findFirst({
    where: { organizationId, employeeCode: { in: candidates }, isActive: true, user: { isActive: true } },
    select: { id: true, userId: true, fullName: true, user: { select: { memberships: { where: { organizationId }, select: { pinHash: true } } } } },
  });
  const pinHash = employee?.user?.memberships?.[0]?.pinHash;
  if (!employee || !pinHash) throw invalid;

  await countPinAttempt(employee.userId, organizationId);
  if (!(await verifyPassword(pin, pinHash))) throw invalid;

  await resetPinAttempts(employee.userId, organizationId);
  await rememberOperator(organizationId, employee.id);
  return { employeeId: employee.id, name: employee.fullName };
}

export async function stationStatus(organizationId: string) {
  const [org, device] = await Promise.all([
    prisma.organization.findUnique({ where: { id: organizationId }, select: { stationModeEnabled: true } }),
    isStationDevice(organizationId),
  ]);
  const enabled = Boolean(org?.stationModeEnabled);
  const employeeId = enabled && device ? await rememberedEmployeeId(organizationId) : null;
  const employee = employeeId ? await loadEmployee(organizationId, employeeId) : null;
  return { enabled, device, operator: employee ? { name: employee.fullName } : null };
}

/**
 * Quién firma una acción. Fuera de una estación es la propia sesión; en una
 * estación exige un empleado identificado que además tenga el permiso.
 */
export async function resolveOperator(
  session: Session,
  organizationId: string,
  permission: PermissionKey
): Promise<{ operator: StationOperator } | { response: NextResponse }> {
  const own = { operator: { userId: session.user.id, employeeId: null, name: null } };
  // Sin la marca del equipo no se consulta nada: así todo lo demás sigue igual.
  if (!(await isStationDevice(organizationId))) return own;
  const org = await prisma.organization.findUnique({ where: { id: organizationId }, select: { stationModeEnabled: true } });
  if (!org?.stationModeEnabled) return own;

  const employeeId = await rememberedEmployeeId(organizationId);
  const employee = employeeId ? await loadEmployee(organizationId, employeeId) : null;
  if (!employee) {
    return {
      response: NextResponse.json(
        { ok: false, code: "operator_required", error: "Identifícate con tu número de empleado y PIN" },
        { status: 428 }
      ),
    };
  }
  const access = await employeeAccess(organizationId, employee.user?.memberships?.[0]);
  if (!access || !can(access, permission, session.user.planDenied ?? [])) {
    await clearOperator();
    return { response: NextResponse.json({ ok: false, error: `${employee.fullName} no tiene permiso para esta acción` }, { status: 403 }) };
  }
  await rememberOperator(organizationId, employee.id);
  return { operator: { userId: employee.userId, employeeId: employee.id, name: employee.fullName, access } };
}

/**
 * Firma de estación para las rutas que escriben: se llama justo después del guard
 * del módulo. En una estación, el resto de la ruta queda a nombre del empleado y
 * limitado a lo que él también puede. Devuelve la respuesta a enviar, o `null`.
 */
export async function stationSign(
  guard: { session: { user: unknown } } | { userId: string; organizationId: string },
  permission: PermissionKey
): Promise<NextResponse | null> {
  // Sin la marca del equipo no se hace nada más: el resto de la operación no cambia.
  if (!(await cookies()).get(DEVICE_COOKIE)) return null;
  const session = "session" in guard ? (guard.session as unknown as Session) : await getServerSession(authOptions);
  const organizationId = "organizationId" in guard ? (guard.organizationId as string) : effectiveOrgId(session);
  if (!session?.user || !organizationId) return NextResponse.json({ ok: false, error: "No autorizado" }, { status: 401 });
  try {
    const result = await resolveOperator(session, organizationId, permission);
    if ("response" in result) return result.response;
    const { userId, access } = result.operator;
    if (!access) return null;
    if ("userId" in guard) guard.userId = userId;
    const mine = narrowAccess({ role: session.user.role, permissions: session.user.permissions ?? [] }, access, isFullAccessRole);
    session.user.id = userId;
    session.user.role = mine.role as Session["user"]["role"];
    session.user.permissions = mine.permissions;
    return null;
  } catch (err) {
    return stationErrorResponse(err);
  }
}

export function stationErrorResponse(err: unknown): NextResponse {
  if (err instanceof StationError) return NextResponse.json({ ok: false, error: err.message, code: err.code }, { status: err.status });
  console.error("[station]", err);
  return NextResponse.json({ ok: false, error: "Error interno" }, { status: 500 });
}
