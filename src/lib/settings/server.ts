import { isUniqueViolation, prisma } from "@/lib/db";
import type { $Enums, Prisma, BusinessMode } from "@prisma/client";
import { PERMISSIONS } from "@/lib/auth/permission-keys";
import { DEFAULT_TICKET_WHATSAPP_MESSAGE, TICKET_MESSAGE_MAX } from "@/lib/pos/ticket-whatsapp";
import {
  roleAllowedInOrg,
  roleIdToEnum,
  ROLE_MODE_GATE_MESSAGE,
} from "@/lib/settings/system-roles";

// FASE 15 — Servidor de ajustes: empresa, perfil, usuarios, roles, invitaciones,
// lealtad y supervisor.

const toNum = (v: Prisma.Decimal | number | string | null): number =>
  v == null ? 0 : Number(v);

// ── Empresa (15.2) ───────────────────────────────────────────────────────────

export interface CompanyProfileInput {
  legalName?: string | null;
  tradeName?: string | null;
  taxId?: string | null;
  logoUrl?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  postalCode?: string | null;
  country?: string | null;
  phone?: string | null;
  email?: string | null;
  website?: string | null;
  ticketFooter?: string | null;
  whatsappTicketMessage?: string | null;
}

export async function getCompanyProfile(organizationId: string) {
  const [profile, organization] = await Promise.all([
    prisma.companyProfile.findUnique({ where: { organizationId } }),
    prisma.organization.findUnique({
      where: { id: organizationId },
      select: { name: true },
    }),
  ]);
  return (
    profile ?? {
      id: "",
      organizationId,
      legalName: null,
      tradeName: organization?.name ?? "",
      taxId: null,
      logoUrl: null,
      address: null,
      city: null,
      state: null,
      postalCode: null,
      country: null,
      phone: null,
      email: null,
      website: null,
      ticketFooter: null,
      whatsappTicketMessage: null,
      createdAt: new Date(0),
      updatedAt: new Date(0),
    }
  );
}

export async function upsertCompanyProfile(organizationId: string, input: CompanyProfileInput) {
  if (!input.tradeName?.trim()) {
    throw new Error("El nombre de la empresa es obligatorio");
  }
  const data = { ...input, tradeName: input.tradeName.trim() };
  if (input.whatsappTicketMessage !== undefined) {
    const message = String(input.whatsappTicketMessage ?? "").trim();
    if (message.length > TICKET_MESSAGE_MAX) throw new Error(`El mensaje de WhatsApp admite hasta ${TICKET_MESSAGE_MAX} caracteres`);
    // Igual al predeterminado o vacío = null: así sigue las mejoras futuras del mensaje por defecto.
    data.whatsappTicketMessage = message && message !== DEFAULT_TICKET_WHATSAPP_MESSAGE ? message : null;
  }
  const upsert = () =>
    prisma.companyProfile.upsert({
      where: { organizationId },
      update: data,
      create: { organizationId, ...data },
    });
  try {
    return await upsert();
  } catch (err) {
    // Upsert no atómico en MySQL: reintentar resuelve la carrera como update.
    if (!isUniqueViolation(err)) throw err;
    return upsert();
  }
}

// ── Perfil de usuario (15.1) ────────────────────────────────────────────────

export interface ProfileInput {
  fullName?: string;
  phone?: string | null;
  email?: string;
  avatarUrl?: string | null;
}

export async function getMyProfile(userId: string) {
  return prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, email: true, fullName: true, avatarUrl: true, phone: true },
  });
}

export async function updateMyProfile(userId: string, input: ProfileInput) {
  return prisma.user.update({
    where: { id: userId },
    data: {
      ...(input.fullName !== undefined ? { fullName: input.fullName } : {}),
      ...(input.phone !== undefined ? { phone: input.phone } : {}),
      ...(input.email !== undefined ? { email: input.email } : {}),
      ...(input.avatarUrl !== undefined ? { avatarUrl: input.avatarUrl } : {}),
    },
    select: { id: true, email: true, fullName: true, avatarUrl: true, phone: true },
  });
}

// ── Usuarios (15.4) ─────────────────────────────────────────────────────────

export interface OrgUserRow {
  membershipId: string;
  userId: string;
  fullName: string;
  email: string;
  avatarUrl: string | null;
  phone: string | null;
  isActive: boolean;
  role: string;
  roleId: string | null;
  isEmployee: boolean;
}

export async function listOrgUsers(organizationId: string): Promise<OrgUserRow[]> {
  const memberships = await prisma.membership.findMany({
    where: { organizationId },
    include: { user: { select: { id: true, fullName: true, email: true, avatarUrl: true, phone: true, isActive: true } } },
    orderBy: { createdAt: "asc" },
  });

  const employeeUserIds = new Set(
    (
      await prisma.employee.findMany({
        where: { organizationId },
        select: { userId: true },
      })
    ).map((e) => e.userId)
  );

  return memberships.map((m) => ({
    membershipId: m.id,
    userId: m.user.id,
    fullName: m.user.fullName,
    email: m.user.email,
    avatarUrl: m.user.avatarUrl,
    phone: m.user.phone,
    isActive: m.user.isActive,
    role: m.role,
    roleId: m.roleId,
    isEmployee: employeeUserIds.has(m.user.id),
  }));
}

export async function updateMembershipRole(
  membershipId: string,
  role?: string,
  roleId?: string,
  callerOrganizationId?: string
): Promise<{ ok: boolean }> {
  // La membresía debe existir y pertenecer a la organización del llamador
  // (evita modificar miembros de otra empresa con un id adivinado).
  const membership = await prisma.membership.findUnique({
    where: { id: membershipId },
    select: { organizationId: true },
  });
  if (!membership) throw new Error("Membresía no encontrada");
  if (callerOrganizationId && membership.organizationId !== callerOrganizationId) {
    throw new Error("Membresía no encontrada");
  }

  const data: { role?: $Enums.OrgRole; roleId?: string | null } = {};
  if (roleId) {
    // Asignar rol por foreign key (sistema híbrido / roles del modo).
    const roleRecord = await prisma.role.findUnique({
      where: { id: roleId },
      select: { id: true, isSystem: true, businessMode: true, organizationId: true },
    });
    if (!roleRecord) throw new Error("Rol no encontrado");

    // Compuerta de modo siempre activa (igual que la asignación del superAdmin):
    // un rol de sistema de otro modo (mesero/cocina/agente…) o un rol custom de
    // otra empresa no puede asignarse a esta organización.
    const org = await prisma.organization.findUnique({
      where: { id: membership.organizationId },
      select: { businessMode: true },
    });
    if (!roleAllowedInOrg(roleRecord, org?.businessMode ?? "retail", membership.organizationId)) {
      throw new Error(ROLE_MODE_GATE_MESSAGE);
    }

    data.roleId = roleId;
    // El enum efectivo siempre acompaña al roleId (owner→owner, gerente→manager,
    // mesero/cocina/repartidor→cashier…) para que el rol grueso no quede viejo.
    data.role = roleIdToEnum(roleId);
    // Permite un override explícito del enum si el cliente lo manda.
    if (role && ["owner", "manager", "cashier", "admin"].includes(role)) {
      data.role = role as $Enums.OrgRole;
    }
  } else if (role && ["owner", "manager", "cashier"].includes(role)) {
    data.role = role as $Enums.OrgRole;
    data.roleId = null;
  }
  if (Object.keys(data).length === 0) throw new Error("Rol inválido");
  await prisma.membership.update({ where: { id: membershipId }, data });
  return { ok: true };
}

export async function setUserActive(userId: string, isActive: boolean): Promise<{ ok: boolean }> {
  await prisma.user.update({ where: { id: userId }, data: { isActive } });
  return { ok: true };
}

export async function removeMembership(
  membershipId: string,
  callerOrganizationId?: string
): Promise<{ ok: boolean }> {
  const membership = await prisma.membership.findUnique({
    where: { id: membershipId },
    select: { organizationId: true },
  });
  if (!membership) throw new Error("Membresía no encontrada");
  if (callerOrganizationId && membership.organizationId !== callerOrganizationId) {
    throw new Error("Membresía no encontrada");
  }
  await prisma.membership.delete({ where: { id: membershipId } });
  return { ok: true };
}

// ── Roles (14.x / 15.4) ─────────────────────────────────────────────────────

export interface RoleRow {
  id: string;
  name: string;
  description: string | null;
  isSystem: boolean;
  organizationId: string | null;
  /** Modo de negocio al que aplica este rol de sistema (null = compartido). */
  businessMode: BusinessMode | null;
  permissionCount: number;
}

export async function listRoles(organizationId: string): Promise<RoleRow[]> {
  // Roles visibles: los de la empresa + los roles de sistema que aplican al
  // modo de negocio de la organización. Los compartidos (businessMode = null)
  // se muestran siempre; los específicos de un modo solo si la org es de ese
  // modo (hybrid tiene su propio set: mesero/cocina incluidos).
  const org = await prisma.organization.findUnique({
    where: { id: organizationId },
    select: { businessMode: true },
  });
  const mode = org?.businessMode ?? "retail";

  const roles = await prisma.role.findMany({
    where: {
      OR: [
        { organizationId },
        {
          isSystem: true,
          OR: [{ businessMode: null }, { businessMode: mode }],
        },
      ],
    },
    include: { _count: { select: { permissions: true } } },
    orderBy: [{ isSystem: "desc" }, { name: "asc" }],
  });
  return roles.map((r) => ({
    id: r.id,
    name: r.name,
    description: r.description,
    isSystem: r.isSystem,
    organizationId: r.organizationId,
    businessMode: r.businessMode,
    permissionCount: r._count.permissions,
  }));
}

async function assertManageableRole(roleId: string, organizationId: string, isSuperadmin: boolean, allowSystemRead = false) {
  const role = await prisma.role.findUnique({ where: { id: roleId }, select: { id: true, isSystem: true, organizationId: true, businessMode: true } });
  if (!role || (role.organizationId !== organizationId && !(isSuperadmin && role.organizationId === null) && !(allowSystemRead && role.isSystem))) throw new Error("Rol no disponible en esta organización");
  if (!isSuperadmin && ["system-admin", "system-superadmin"].includes(role.id)) throw new Error("Rol no disponible");
  if (role.isSystem && !isSuperadmin) {
    const organization = await prisma.organization.findUnique({ where: { id: organizationId }, select: { businessMode: true } });
    if (!organization || !roleAllowedInOrg(role, organization.businessMode, organizationId)) throw new Error("Rol no disponible para este giro");
  }
  // Solo el SuperAdmin modifica los permisos de un rol de sistema (afecta a todas las empresas).
  if (role.isSystem && !allowSystemRead && !isSuperadmin) throw new Error("Los roles del sistema solo los modifica el SuperAdmin");
  if (role.isSystem && !allowSystemRead && role.id === "system-superadmin") throw new Error("El rol superadmin conserva siempre acceso total");
  return role;
}

export async function getRolePermissions(roleId: string, organizationId: string, isSuperadmin: boolean): Promise<string[]> {
  await assertManageableRole(roleId, organizationId, isSuperadmin, true);
  const rps = await prisma.rolePermission.findMany({
    where: { roleId, organizationId: null },
    select: { permissionKey: true },
  });
  return rps.map((rp) => rp.permissionKey);
}

export async function setRolePermissions(roleId: string, keys: string[], organizationId: string, isSuperadmin: boolean): Promise<{ ok: boolean }> {
  const role = await assertManageableRole(roleId, organizationId, isSuperadmin);
  const valid = new Set(PERMISSIONS.map((p) => p.key));
  const filtered = keys.filter((k) => valid.has(k as never));
  if (!isSuperadmin && (filtered.includes("organizations.manage") || filtered.includes("loyalty.autobilling"))) throw new Error("Ese permiso está reservado al SuperAdmin");
  await prisma.$transaction([
    prisma.rolePermission.deleteMany({ where: { roleId, organizationId: null } }),
    prisma.rolePermission.createMany({
      data: filtered.map((k) => ({ roleId, permissionKey: k, allowed: true })),
    }),
    // El seeder respeta lo que el SuperAdmin dejó en los roles de sistema.
    ...(role.isSystem ? [prisma.role.update({ where: { id: roleId }, data: { permissionsEdited: true } })] : []),
  ]);
  return { ok: true };
}

export async function createRole(
  organizationId: string,
  input: { name: string; description?: string | null; copyRoleId?: string | null; global?: boolean },
  isSuperadmin = false
): Promise<RoleRow> {
  if (!input.name?.trim()) throw new Error("El nombre es obligatorio");
  if (!isSuperadmin && ["admin", "superadmin"].includes(input.name.trim().toLowerCase())) throw new Error("Ese nombre está reservado para roles del sistema");
  if (input.global && !isSuperadmin) throw new Error("Solo el SuperAdmin puede crear roles globales");
  if (input.copyRoleId) await assertManageableRole(input.copyRoleId, organizationId, isSuperadmin, true);
  // SuperAdmin puede crear roles globales (organizationId = null)
  const scopeOrgId = input.global ? null : organizationId;
  const created = await prisma.role.create({
    data: {
      organizationId: scopeOrgId,
      name: input.name.trim(),
      description: input.description ?? null,
      isSystem: false,
    },
  });

  if (input.copyRoleId) {
    const source = await prisma.rolePermission.findMany({
      where: { roleId: input.copyRoleId, organizationId: null },
      select: { permissionKey: true },
    });
    if (source.length) {
      await prisma.rolePermission.createMany({
      data: source.filter((s) => isSuperadmin || s.permissionKey !== "organizations.manage").map((s) => ({ roleId: created.id, permissionKey: s.permissionKey, allowed: true })),
      });
    }
  }

  return {
    id: created.id,
    name: created.name,
    description: created.description,
    isSystem: created.isSystem,
    organizationId: created.organizationId,
    businessMode: created.businessMode,
    permissionCount: input.copyRoleId
      ? await prisma.rolePermission.count({ where: { roleId: created.id } })
      : 0,
  };
}

export async function updateRole(
  roleId: string,
  input: { name?: string; description?: string | null; global?: boolean },
  organizationId: string,
  isSuperadmin: boolean
): Promise<{ ok: boolean }> {
  await assertManageableRole(roleId, organizationId, isSuperadmin);
  if (input.global !== undefined && !isSuperadmin) throw new Error("Solo el SuperAdmin puede cambiar el alcance del rol");
  if (!isSuperadmin && input.name && ["admin", "superadmin"].includes(input.name.trim().toLowerCase())) throw new Error("Ese nombre está reservado para roles del sistema");
  const data: Record<string, unknown> = {};
  if (input.name !== undefined) data.name = input.name.trim();
  if (input.description !== undefined) data.description = input.description;
  if (input.global !== undefined) data.organizationId = input.global ? null : undefined;
  await prisma.role.update({ where: { id: roleId }, data });
  return { ok: true };
}

export async function deleteRole(roleId: string, organizationId: string, isSuperadmin: boolean): Promise<{ ok: boolean }> {
  await assertManageableRole(roleId, organizationId, isSuperadmin);
  await prisma.role.delete({ where: { id: roleId } });
  return { ok: true };
}

// ── Invitaciones (15.5) ─────────────────────────────────────────────────────

export interface InvitationRow {
  id: string;
  email: string;
  role: string;
  roleId: string | null;
  status: string;
  locationId: string | null;
  createdAt: string;
  acceptedAt: string | null;
}

export async function listInvitations(organizationId: string): Promise<InvitationRow[]> {
  const rows = await prisma.userInvitation.findMany({
    where: { organizationId },
    orderBy: { createdAt: "desc" },
  });
  return rows.map((i) => ({
    id: i.id,
    email: i.email,
    role: i.role,
    roleId: null, // UserInvitation uses enum, not roleId
    status: i.status,
    locationId: i.locationId,
    createdAt: i.createdAt.toISOString(),
    acceptedAt: i.acceptedAt?.toISOString() ?? null,
  }));
}

export async function createInvitation(
  organizationId: string,
  input: { email: string; role?: string; roleId?: string; locationId?: string | null }
): Promise<InvitationRow> {
  const email = input.email.trim().toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("Email inválido");
  }

  // Determine the role enum value
  let roleEnum: $Enums.OrgRole = "cashier";
  if (input.roleId) {
    // Look up the role name from the Role model and map to enum
    const roleRecord = await prisma.role.findUnique({ where: { id: input.roleId }, select: { name: true } });
    if (roleRecord) {
      const nameLower = roleRecord.name.toLowerCase();
      if (nameLower.includes("owner") || nameLower.includes("propietario")) roleEnum = "owner";
      else if (nameLower.includes("manager") || nameLower.includes("gerente")) roleEnum = "manager";
      else if (nameLower.includes("admin")) roleEnum = "admin";
      else roleEnum = "cashier";
    }
  } else if (input.role && ["owner", "manager", "cashier", "admin"].includes(input.role)) {
    roleEnum = input.role as $Enums.OrgRole;
  }

  // No duplicar invitaciones pendientes.
  const existing = await prisma.userInvitation.findFirst({
    where: { organizationId, email, status: "pending" },
  });
  if (existing) throw new Error("Ya existe una invitación pendiente para este email");

  const created = await prisma.userInvitation.create({
    data: { organizationId, email, role: roleEnum, locationId: input.locationId ?? null },
  });

  return {
    id: created.id,
    email: created.email,
    role: created.role,
    roleId: input.roleId ?? null,
    status: created.status,
    locationId: created.locationId,
    createdAt: created.createdAt.toISOString(),
    acceptedAt: null,
  };
}

export async function revokeInvitation(id: string): Promise<{ ok: boolean }> {
  const inv = await prisma.userInvitation.findUnique({ where: { id } });
  if (!inv) throw new Error("Invitación no encontrada");
  await prisma.userInvitation.delete({ where: { id } });
  return { ok: true };
}

// ── Lealtad (15.6) ──────────────────────────────────────────────────────────

export interface LoyaltySettings {
  pointsPerCurrency: number;
  pointValue: number;
  loyaltyEnabled: boolean;
}

export async function getLoyaltySettings(organizationId: string): Promise<LoyaltySettings> {
  const org = await prisma.organization.findUnique({
    where: { id: organizationId },
    select: { pointsPerCurrency: true, pointValue: true, loyaltyEnabled: true },
  });
  return {
    pointsPerCurrency: toNum(org?.pointsPerCurrency ?? null),
    pointValue: toNum(org?.pointValue ?? null),
    loyaltyEnabled: org?.loyaltyEnabled ?? true,
  };
}

export async function updateLoyaltySettings(
  organizationId: string,
  input: { pointsPerCurrency?: number; pointValue?: number; loyaltyEnabled?: boolean }
): Promise<LoyaltySettings> {
  const org = await prisma.organization.update({
    where: { id: organizationId },
    data: {
      ...(input.pointsPerCurrency !== undefined ? { pointsPerCurrency: input.pointsPerCurrency } : {}),
      ...(input.pointValue !== undefined ? { pointValue: input.pointValue } : {}),
      ...(input.loyaltyEnabled !== undefined ? { loyaltyEnabled: input.loyaltyEnabled } : {}),
    },
    select: { pointsPerCurrency: true, pointValue: true, loyaltyEnabled: true },
  });
  return {
    pointsPerCurrency: toNum(org.pointsPerCurrency),
    pointValue: toNum(org.pointValue),
    loyaltyEnabled: org.loyaltyEnabled,
  };
}

// ── Supervisor (15.7) ───────────────────────────────────────────────────────

export const SUPERVISOR_ACTIONS = [
  { key: "discount", label: "Descuento manual (mayor al límite)" },
  { key: "void", label: "Cancelar venta" },
  { key: "refund", label: "Devolución" },
  { key: "credit", label: "Venta a crédito" },
  { key: "served_items", label: "Quitar o disminuir artículos ya llevados a la mesa" },
] as const;

export interface SupervisorSettings {
  required: boolean;
  actions: string[];
}

export async function getSupervisorSettings(organizationId: string): Promise<SupervisorSettings> {
  const org = await prisma.organization.findUnique({
    where: { id: organizationId },
    select: { supervisorApproval: true },
  });
  const raw = (org?.supervisorApproval ?? {}) as Partial<SupervisorSettings>;
  return {
    required: Boolean(raw.required),
    actions: Array.isArray(raw.actions) ? raw.actions : [],
  };
}

export async function updateSupervisorSettings(
  organizationId: string,
  input: { required?: boolean; actions?: string[] }
): Promise<SupervisorSettings> {
  const current = await getSupervisorSettings(organizationId);
  const next: SupervisorSettings = {
    required: input.required ?? current.required,
    actions: input.actions ?? current.actions,
  };
  await prisma.organization.update({
    where: { id: organizationId },
    data: { supervisorApproval: next as unknown as Prisma.InputJsonValue },
  });
  return next;
}
