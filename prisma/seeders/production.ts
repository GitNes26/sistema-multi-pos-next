import bcrypt from "bcryptjs"
import { Prisma } from "@prisma/client"
import { prisma } from "../../src/lib/db/client"
import { PERMISSIONS } from "../../src/lib/auth/permission-keys"
import { isNessikTestEnabled, seedNessikTest } from "./nessik-test"
import { DEFAULT_PLAN_EXCLUSIONS, PLAN_PERMISSION_KEYS } from "../../src/lib/billing/plan-permissions"

// FASE 1.3.1 + FASE 2.8 — Seed de producción (base mínima)
// - SuperAdmin default
// - 30 permisos predefinidos (fuente: src/lib/auth/permission-keys.ts)
// - Roles default de sistema: compartidos (owner, cashier, courier…) +
//   un set por modo de negocio (food_service → mesero/cocina, services →
//   agente, rental → agente de renta; hybrid → mesero/cocina).
// - Unidades de medida del sistema (PLAN §6b)

const SUPERADMIN_EMAIL = process.env.SUPERADMIN_EMAIL ?? "admin@multi-pos.com"
const SUPERADMIN_PASSWORD = process.env.SUPERADMIN_PASSWORD ?? "Admin123!"
const SUPERADMIN_NAME = process.env.SUPERADMIN_NAME ?? "Super Admin"

// organizations.manage es exclusivo del superAdmin (no va en owner/admin).
const allPermissionKeys = PERMISSIONS.map((p) => p.key)
const appPermissionKeys = PERMISSIONS.filter(
  (p) => p.key !== "organizations.manage" && p.key !== "loyalty.autobilling"
).map((p) => p.key)

// ── Roles de sistema por businessMode ──────────────────────────────────────
// Los compartidos (businessMode = null) aplican a cualquier organización.
// Cada modo agrega su set propio: food_service/hybrid suman mesero y cocina
// (KDS), services suma agente de atención, rental suma agente de renta.
// Los ids son estables para upsert: `system-{name}` (compartidos, mantienen
// el fallback por enum en permissionsForRole) y `system-{mode}-{name}`.

type BusinessMode = "retail" | "food_service" | "services" | "rental" | "hybrid"

type SystemRoleDef = {
  id: string
  name: string
  description: string
  /** null = compartido a todas las organizaciones. */
  businessMode?: BusinessMode | null
  permissions: readonly string[]
}

// Mesero: toma pedidos, atiende mesas y los manda a cocina (no toca caja).
const WAITER_PERMISSIONS = [
  "pos.use",
  "products.view",
  "customers.view",
  "customers.manage",
  "promotions.view",
  "sales.view",
  "orders.view",
  "orders.manage",
  "locations.view",
] as const

// Cocina (KDS): ve los pedidos y opera el tablero (kds.operate). SIN
// orders.manage ni delivery.manage: la cocina no confirma pedidos ni entregas.
const KITCHEN_PERMISSIONS = [
  "orders.view",
  "kds.operate",
  "products.view",
] as const

// Trabajador completo: todo lo operativo que se reparte entre cajero, mesero, cocina, repartidor,
// almacén, agente de servicios y de renta, para negocios con una sola persona que hace de todo.
// No incluye administración (usuarios, ajustes, sucursales, nómina, descuentos manuales ni cancelaciones).
const ALL_ROUNDER_PERMISSIONS = [
  "pos.use",
  "products.view",
  "inventory.view",
  "inventory.manage",
  "inventory.revision",
  "transfers.view",
  "transfers.request",
  "transfers.dispatch",
  "transfers.receive",
  "purchasing.view",
  "purchasing.receive",
  "customers.view",
  "customers.manage",
  "promotions.view",
  "loyalty.redeem",
  "warranties.redeem",
  "sales.view",
  "cash.open",
  "cash.close",
  "orders.view",
  "orders.manage",
  "kds.operate",
  "delivery.manage",
  "locations.view",
  "appointments.view",
  "appointments.manage",
  "reservations.view",
  "reservations.manage",
  "appointments.checkin",
  "assets.view",
  "assets.manage",
  "stations.view",
  "service_orders.view",
  "service_orders.manage",
] as const

export const SYSTEM_ROLES: readonly SystemRoleDef[] = [
  // ── Compartidos (todos los modos de negocio) ─────────────────────────────
  {
    id: "system-superadmin",
    name: "superadmin",
    description: "Acceso total al sistema",
    permissions: allPermissionKeys,
  },
  {
    id: "system-owner",
    name: "Propietario",
    description: "Dueño de la empresa: acceso total",
    permissions: appPermissionKeys,
  },
  {
    id: "system-admin",
    name: "Admin",
    description: "Admin multi-empresa: acceso total en sus organizaciones",
    permissions: appPermissionKeys,
  },
  {
    id: "system-manager",
    name: "Gerente",
    description: "Gerente: todo excepto gestión de usuarios",
    permissions: appPermissionKeys.filter((k) => k !== "users.manage"),
  },
  {
    id: "system-cashier",
    name: "Cajero",
    description: "Cajero: POS, catálogos y caja",
    permissions: [
      "pos.use",
      "products.view",
      "inventory.view",
      "transfers.view",
      "transfers.receive",
      "customers.view",
      "customers.manage",
      "promotions.view",
      "loyalty.redeem",
      "warranties.redeem",
      "sales.view",
      "cash.open",
      "cash.close",
      "orders.view",
      "orders.manage",
      "locations.view",
      "assets.view",
      "assets.manage",
      "stations.view",
      "service_orders.view",
      "service_orders.manage",
    ],
  },
  {
    id: "system-all-rounder",
    name: "Trabajador completo",
    description:
      "Trabajador completo: caja, pedidos, cocina, reparto, inventario, citas y reservaciones en un solo rol (para quien hace de todo)",
    permissions: ALL_ROUNDER_PERMISSIONS,
  },
  {
    id: "system-courier",
    name: "Repartidor",
    description:
      "Repartidor: entrega a domicilio y su estatus (no opera el KDS)",
    permissions: [
      "orders.view",
      "delivery.manage",
      "customers.view",
      "locations.view",
    ],
  },
  {
    id: "system-customer",
    name: "customer",
    description: "Cliente con cuenta en el portal (sin permisos de panel)",
    permissions: [],
  },

  // ── food_service: mesero + cocina (KDS) ───────────────────────────────────
  {
    id: "system-food_service-waiter",
    name: "Mesero",
    businessMode: "food_service",
    description: "Mesero: tickets de mesas y pedidos a cocina",
    permissions: WAITER_PERMISSIONS,
  },
  {
    id: "system-food_service-kitchen",
    name: "Cocina (KDS)",
    businessMode: "food_service",
    description:
      "Cocina (KDS): ve y actualiza pedidos en la pantalla de cocina",
    permissions: KITCHEN_PERMISSIONS,
  },

  // ── services: agente de atención ─────────────────────────────────────────
  {
    id: "system-services-attendant",
    name: "Agente de atención",
    businessMode: "services",
    description:
      "Agente de atención: agenda de citas, clientes y cobro en caja",
    permissions: [
      "pos.use",
      "products.view",
      "customers.view",
      "customers.manage",
      "promotions.view",
      "loyalty.redeem",
      "warranties.redeem",
      "sales.view",
      "orders.view",
      "orders.manage",
      "locations.view",
      "appointments.view",
      "appointments.manage",
      "appointments.checkin",
      "assets.view",
      "assets.manage",
      "stations.view",
      "service_orders.view",
      "service_orders.manage",
    ],
  },

  // ── rental: agente de renta ──────────────────────────────────────────────
  {
    id: "system-rental-agent",
    name: "Agente de renta",
    businessMode: "rental",
    description:
      "Agente de renta: reservaciones y disponibilidad, clientes y cobro en caja",
    permissions: [
      "pos.use",
      "products.view",
      "customers.view",
      "customers.manage",
      "promotions.view",
      "sales.view",
      "orders.view",
      "orders.manage",
      "locations.view",
      "reservations.view",
      "reservations.manage",
    ],
  },

  // ── hybrid: incluye los roles específicos de food_service ─────────────────
  {
    id: "system-hybrid-waiter",
    name: "Mesero",
    businessMode: "hybrid",
    description: "Mesero: tickets de mesas y pedidos a cocina",
    permissions: WAITER_PERMISSIONS,
  },
  {
    id: "system-hybrid-kitchen",
    name: "Cocina (KDS)",
    businessMode: "hybrid",
    description:
      "Cocina (KDS): ve y actualiza pedidos en la pantalla de cocina",
    permissions: KITCHEN_PERMISSIONS,
  },
]

// Unidades del sistema (organizationId = null → globales)
export const SYSTEM_UNITS = [
  {
    name: "Kilogramo",
    abbreviation: "kg",
    type: "weight",
    baseUnit: "g",
    conversionFactor: "1000",
  },
  {
    name: "Gramo",
    abbreviation: "g",
    type: "weight",
    baseUnit: "g",
    conversionFactor: "1",
  },
  {
    name: "Litro",
    abbreviation: "lt",
    type: "volume",
    baseUnit: "ml",
    conversionFactor: "1000",
  },
  {
    name: "Mililitro",
    abbreviation: "ml",
    type: "volume",
    baseUnit: "ml",
    conversionFactor: "1",
  },
  {
    name: "Pieza",
    abbreviation: "pza",
    type: "piece",
    baseUnit: "pza",
    conversionFactor: "1",
  },
  {
    name: "Metro",
    abbreviation: "m",
    type: "length",
    baseUnit: "cm",
    conversionFactor: "100",
  },
  {
    name: "Centímetro",
    abbreviation: "cm",
    type: "length",
    baseUnit: "cm",
    conversionFactor: "1",
  },
  {
    name: "Pulgada",
    abbreviation: "in",
    type: "length",
    baseUnit: "cm",
    conversionFactor: "2.54",
  },
  {
    name: "Peso (monto)",
    abbreviation: "peso",
    type: "amount",
    baseUnit: "peso",
    conversionFactor: "1",
  },
] as const

// FASE 14.4 — Menú dinámico predefinido (global, ids fijos para upsert).
type SystemMenuDef = {
  id: string
  parentId: string | null
  type: "section" | "item"
  label: string
  icon: string
  href?: string | null
  permissionKey?: string | null
  sortOrder: number
}

export const SYSTEM_MENUS: SystemMenuDef[] = [
  {
    id: "menu-principal",
    parentId: null,
    type: "section",
    label: "Principal",
    icon: "LayoutDashboard",
    sortOrder: 1,
  },
  {
    id: "menu-panel",
    parentId: "menu-principal",
    type: "item",
    label: "Panel",
    icon: "LayoutDashboard",
    href: "/admin",
    sortOrder: 1,
  },
  {
    id: "menu-pos",
    parentId: "menu-principal",
    type: "item",
    label: "POS",
    icon: "Store",
    href: "/pos",
    permissionKey: "pos.use",
    sortOrder: 2,
  },
  {
    id: "menu-ventas",
    parentId: "menu-principal",
    type: "item",
    label: "Ventas",
    icon: "ShoppingCart",
    href: "/admin/sales",
    permissionKey: "sales.view",
    sortOrder: 3,
  },
  {
    id: "menu-ganancias",
    parentId: "menu-principal",
    type: "item",
    label: "Ganancias",
    icon: "TrendingUp",
    href: "/admin/profit",
    permissionKey: "expenses.view",
    sortOrder: 3.5,
  },
  {
    id: "menu-reportes",
    parentId: "menu-principal",
    type: "item",
    label: "Reportes",
    icon: "ChartColumn",
    href: "/admin/reports",
    permissionKey: "reports.view",
    sortOrder: 4,
  },
  {
    id: "menu-bi",
    parentId: "menu-principal",
    type: "item",
    label: "BI",
    icon: "Sparkles",
    href: "/admin/reports/bi",
    permissionKey: "reports.view",
    sortOrder: 4.5,
  },
  {
    id: "menu-notificaciones",
    parentId: "menu-principal",
    type: "item",
    label: "Notificaciones",
    icon: "BellRing",
    href: "/admin/notifications",
    sortOrder: 5,
  },

  {
    id: "menu-catalogos",
    parentId: null,
    type: "section",
    label: "Catálogos",
    icon: "Package",
    sortOrder: 2,
  },
  {
    id: "menu-productos",
    parentId: "menu-catalogos",
    type: "item",
    label: "Productos",
    icon: "Package",
    href: "/admin/products",
    permissionKey: "products.view",
    sortOrder: 1,
  },
  {
    id: "menu-categorias",
    parentId: "menu-catalogos",
    type: "item",
    label: "Categorías",
    icon: "Tags",
    href: "/admin/categories",
    permissionKey: "categories.manage",
    sortOrder: 2,
  },
  {
    id: "menu-medidas",
    parentId: "menu-catalogos",
    type: "item",
    label: "Medidas",
    icon: "Ruler",
    href: "/admin/units",
    permissionKey: "products.manage",
    sortOrder: 3,
  },
  {
    id: "menu-clientes",
    parentId: "menu-catalogos",
    type: "item",
    label: "Clientes",
    icon: "Users",
    href: "/admin/customers",
    permissionKey: "customers.view",
    sortOrder: 4,
  },
  {
    id: "menu-empleados",
    parentId: "menu-catalogos",
    type: "item",
    label: "Empleados",
    icon: "UserCog",
    href: "/admin/employees",
    permissionKey: "employees.view",
    sortOrder: 5,
  },
  {
    id: "menu-puestos",
    parentId: "menu-catalogos",
    type: "item",
    label: "Puestos",
    icon: "Briefcase",
    href: "/admin/positions",
    permissionKey: "employees.view",
    sortOrder: 6,
  },
  {
    id: "menu-nomina",
    parentId: "menu-catalogos",
    type: "item",
    label: "Nómina",
    icon: "HandCoins",
    href: "/admin/payroll",
    permissionKey: "payroll.manage",
    sortOrder: 6,
  },
  {
    id: "menu-combos",
    parentId: "menu-catalogos",
    type: "item",
    label: "Combos",
    icon: "Puzzle",
    href: "/admin/combos",
    permissionKey: "products.manage",
    sortOrder: 7,
  },
  {
    id: "menu-promociones",
    parentId: "menu-catalogos",
    type: "item",
    label: "Promociones",
    icon: "Percent",
    href: "/admin/promotions",
    permissionKey: "promotions.view",
    sortOrder: 8,
  },
  {
    id: "menu-fidelidad",
    parentId: "menu-catalogos",
    type: "item",
    label: "Fidelidad",
    icon: "Gift",
    href: "/admin/loyalty-programs",
    permissionKey: "loyalty.view",
    sortOrder: 8,
  },
  {
    id: "menu-garantias",
    parentId: "menu-catalogos",
    type: "item",
    label: "Garantías",
    icon: "ShieldCheck",
    href: "/admin/warranties",
    permissionKey: "warranties.view",
    sortOrder: 8,
  },
  {
    id: "menu-publicaciones",
    parentId: "menu-catalogos",
    type: "item",
    label: "Publicaciones",
    icon: "Megaphone",
    href: "/admin/publications",
    permissionKey: "publications.manage",
    sortOrder: 9,
  },

  {
    id: "menu-operacion",
    parentId: null,
    type: "section",
    label: "Operación",
    icon: "Boxes",
    sortOrder: 3,
  },
  {
    id: "menu-inventario",
    parentId: "menu-operacion",
    type: "item",
    label: "Inventario",
    icon: "Boxes",
    href: "/admin/inventory",
    permissionKey: "inventory.view",
    sortOrder: 1,
  },
  {
    id: "menu-compras",
    parentId: "menu-operacion",
    type: "item",
    label: "Proveedores y compras",
    icon: "Truck",
    href: "/admin/purchasing",
    permissionKey: "purchasing.view",
    sortOrder: 1.5,
  },
  {
    id: "menu-gastos",
    parentId: "menu-operacion",
    type: "item",
    label: "Gastos",
    icon: "Receipt",
    href: "/admin/expenses",
    permissionKey: "expenses.view",
    sortOrder: 1.7,
  },
  {
    id: "menu-sucursales",
    parentId: "menu-operacion",
    type: "item",
    label: "Sucursales",
    icon: "MapPin",
    href: "/admin/locations",
    permissionKey: "locations.view",
    sortOrder: 2,
  },
  {
    id: "menu-cajas",
    parentId: "menu-operacion",
    type: "item",
    label: "Cajas",
    icon: "Banknote",
    href: "/admin/cashRegisters",
    permissionKey: "locations.view",
    sortOrder: 3,
  },
  {
    id: "menu-pedidos",
    parentId: "menu-operacion",
    type: "item",
    label: "Pedidos",
    icon: "ClipboardList",
    href: "/admin/orders",
    permissionKey: "orders.view",
    sortOrder: 4,
  },
  {
    id: "menu-cedis",
    parentId: "menu-operacion",
    type: "item",
    label: "CEDIS",
    icon: "Warehouse",
    href: "/admin/cedis",
    permissionKey: "cedis.manage",
    sortOrder: 5,
  },
  {
    id: "menu-creditos",
    parentId: "menu-operacion",
    type: "item",
    label: "Crédito",
    icon: "Landmark",
    href: "/admin/credits",
    permissionKey: "orders.view",
    sortOrder: 6,
  },
  {
    id: "menu-mesas",
    parentId: "menu-operacion",
    type: "item",
    label: "Mesas",
    icon: "Armchair",
    href: "/admin/tables",
    permissionKey: "locations.view",
    sortOrder: 7,
  },
  {
    id: "menu-kds",
    parentId: "menu-operacion",
    type: "item",
    label: "Cocina (KDS)",
    icon: "ChefHat",
    href: "/kds",
    permissionKey: "orders.view",
    sortOrder: 8,
  },
  {
    id: "menu-repartidor",
    parentId: "menu-operacion",
    type: "item",
    label: "Mis entregas (repartidor)",
    icon: "Bike",
    href: "/repartidor",
    permissionKey: "delivery.manage",
    sortOrder: 8,
  },
  {
    id: "menu-agenda",
    parentId: "menu-operacion",
    type: "item",
    label: "Agenda de citas",
    icon: "CalendarDays",
    href: "/agenda",
    permissionKey: "appointments.view",
    sortOrder: 9,
  },
  {
    id: "menu-ordenes-servicio",
    parentId: "menu-operacion",
    type: "item",
    label: "Órdenes de servicio",
    icon: "ClipboardList",
    href: "/admin/service-orders",
    permissionKey: "service_orders.view",
    sortOrder: 10,
  },
  {
    id: "menu-vehiculos",
    parentId: "menu-operacion",
    type: "item",
    label: "Vehículos y fichas",
    icon: "Car",
    href: "/admin/assets",
    permissionKey: "assets.view",
    sortOrder: 11,
  },
  {
    id: "menu-bahias",
    parentId: "menu-operacion",
    type: "item",
    label: "Bahías y lugares",
    icon: "LayoutGrid",
    href: "/admin/stations",
    permissionKey: "stations.view",
    sortOrder: 12,
  },
  {
    id: "menu-turnos",
    parentId: "menu-operacion",
    type: "item",
    label: "Pantalla de turnos",
    icon: "MonitorPlay",
    href: "/turnos",
    permissionKey: "service_orders.view",
    sortOrder: 13,
  },
  {
    id: "menu-reservaciones",
    parentId: "menu-operacion",
    type: "item",
    label: "Reservaciones",
    icon: "CalendarRange",
    href: "/reservaciones",
    permissionKey: "reservations.view",
    sortOrder: 10,
  },

  {
    id: "menu-ajustes",
    parentId: null,
    type: "section",
    label: "Ajustes",
    icon: "Settings",
    sortOrder: 4,
  },
  // Plataforma: páginas exclusivas del superadministrador (todas las empresas).
  {
    id: "menu-plataforma",
    parentId: null,
    type: "section",
    label: "Plataforma",
    icon: "ShieldCheck",
    sortOrder: 5,
  },
  {
    id: "menu-apariencia",
    parentId: "menu-ajustes",
    type: "item",
    label: "Apariencia",
    icon: "Palette",
    href: "/admin/settings/appearance",
    permissionKey: "settings.manage",
    sortOrder: 1,
  },
  {
    id: "menu-empresa",
    parentId: "menu-ajustes",
    type: "item",
    label: "Empresa",
    icon: "Building2",
    href: "/admin/settings/company",
    permissionKey: "settings.manage",
    sortOrder: 2,
  },
  {
    id: "menu-lealtad",
    parentId: "menu-ajustes",
    type: "item",
    label: "Lealtad",
    icon: "Sparkles",
    href: "/admin/settings/loyalty",
    permissionKey: "settings.manage",
    sortOrder: 3,
  },
  {
    id: "menu-plantillas",
    parentId: "menu-ajustes",
    type: "item",
    label: "Plantillas",
    icon: "Wand2",
    href: "/admin/settings/templates",
    permissionKey: "settings.manage",
    sortOrder: 3,
  },
  {
    id: "menu-supervisor",
    parentId: "menu-ajustes",
    type: "item",
    label: "Supervisor",
    icon: "ShieldCheck",
    href: "/admin/settings/supervisor",
    permissionKey: "settings.manage",
    sortOrder: 4,
  },
  {
    id: "menu-pagos",
    parentId: "menu-ajustes",
    type: "item",
    label: "Politicas de Pagos",
    icon: "CreditCard",
    href: "/admin/settings/payments",
    permissionKey: "settings.manage",
    sortOrder: 5,
  },
  {
    id: "menu-entrega",
    parentId: "menu-ajustes",
    type: "item",
    label: "Politicas de Entrega",
    icon: "Truck",
    href: "/admin/settings/delivery-policy",
    permissionKey: "settings.manage",
    sortOrder: 5.5,
  },
  {
    id: "menu-credito",
    parentId: "menu-ajustes",
    type: "item",
    label: "Politicas de Crédito",
    icon: "Landmark",
    href: "/admin/settings/credit-policy",
    permissionKey: "settings.manage",
    sortOrder: 5.6,
  },
  // { id: "menu-ajustes-general", parentId: "menu-ajustes", type: "item", label: "Ajustes", icon: "Settings", href: "/admin/settings", permissionKey: "settings.manage", sortOrder: 6 },
  {
    id: "menu-usuarios",
    parentId: "menu-ajustes",
    type: "item",
    label: "Usuarios y permisos",
    icon: "ShieldCheck",
    href: "/admin/settings/users",
    permissionKey: "users.manage",
    sortOrder: 6,
  },
  {
    id: "menu-menus",
    parentId: "menu-plataforma",
    type: "item",
    label: "Menú",
    icon: "Menu",
    href: "/admin/settings/menus",
    permissionKey: "organizations.manage",
    sortOrder: 7,
  },
  {
    id: "menu-organizations",
    parentId: "menu-plataforma",
    type: "item",
    label: "Organizaciones y roles",
    icon: "Building2",
    href: "/admin/settings/organizations",
    permissionKey: "organizations.manage",
    sortOrder: 8,
  },
  {
    id: "menu-my-plan",
    parentId: "menu-ajustes",
    type: "item",
    label: "Mi plan",
    icon: "CreditCard",
    href: "/admin/settings/my-plan",
    permissionKey: "settings.manage",
    sortOrder: 8.1,
  },
  {
    id: "menu-subscriptions",
    parentId: "menu-plataforma",
    type: "item",
    label: "Control de suscripciones",
    icon: "ShieldCheck",
    href: "/admin/settings/subscriptions",
    permissionKey: "organizations.manage",
    sortOrder: 8.2,
  },
  {
    id: "menu-plans",
    parentId: "menu-plataforma",
    type: "item",
    label: "Planes del sistema",
    icon: "CreditCard",
    href: "/admin/settings/plans",
    permissionKey: "organizations.manage",
    sortOrder: 8.3,
  },
  {
    id: "menu-kit",
    parentId: "menu-plataforma",
    type: "item",
    label: "Kit POS",
    icon: "Boxes",
    href: "/admin/settings/kit",
    permissionKey: "kit.manage",
    sortOrder: 8.4,
  },
]

export async function seedProduction() {
  // SuperAdmin
  const passwordHash = await bcrypt.hash(SUPERADMIN_PASSWORD, 10)
  await prisma.user.upsert({
    where: { email: SUPERADMIN_EMAIL },
    update: {
      isActive: true,
      isSuperadmin: true,
      activationRequired: false,
      emailVerified: new Date(),
      legalAcceptedAt: new Date(),
      legalVersion: "2026-09-25",
    },
    create: {
      email: SUPERADMIN_EMAIL,
      passwordHash,
      fullName: SUPERADMIN_NAME,
      isActive: true,
      isSuperadmin: true,
      activationRequired: false,
      emailVerified: new Date(),
      legalAcceptedAt: new Date(),
      legalVersion: "2026-09-25",
    },
  })

  // ¿Es la primera vez que existen los permisos de traslados? (para respaldar lo ya configurado)
  const hadTransferPermissions = !!(await prisma.permission.findUnique({ where: { key: "transfers.view" } }))
  const hadPayrollPermission = !!(await prisma.permission.findUnique({ where: { key: "payroll.manage" } }))
  const hadExpensePermissions = !!(await prisma.permission.findUnique({ where: { key: "expenses.view" } }))
  const hadPanelStats = !!(await prisma.permission.findUnique({ where: { key: "panel.stats" } }))
  const hadToggleServices = !!(await prisma.permission.findUnique({ where: { key: "pos.toggle_services" } }))
  const hadVerticalPermissions = !!(await prisma.permission.findUnique({ where: { key: "assets.view" } }))
  const hadLoyaltyPermissions = !!(await prisma.permission.findUnique({ where: { key: "loyalty.view" } }))
  const hadServiceAuthPermissions = !!(await prisma.permission.findUnique({ where: { key: "services.cancel" } }))

  // Permisos
  for (const p of PERMISSIONS) {
    await prisma.permission.upsert({
      where: { key: p.key },
      update: { module: p.module, action: p.action, label: p.label },
      create: {
        key: p.key,
        module: p.module,
        action: p.action,
        label: p.label,
      },
    })
  }

  // Roles de sistema (compartidos + por modo de negocio)
  for (const def of SYSTEM_ROLES) {
    const role = await prisma.role.upsert({
      where: { id: def.id },
      update: {
        name: def.name,
        description: def.description,
        isSystem: true,
        businessMode: def.businessMode ?? null,
      },
      create: {
        id: def.id,
        name: def.name,
        description: def.description,
        isSystem: true,
        businessMode: def.businessMode ?? null,
      },
    })
    // Si el SuperAdmin ya ajustó los permisos de este rol, se respetan.
    if (role.permissionsEdited) continue
    await prisma.rolePermission.deleteMany({
      where: { roleId: role.id, organizationId: null },
    })
    if (def.permissions.length > 0) {
      await prisma.rolePermission.createMany({
        data: def.permissions.map((key) => ({
          roleId: role.id,
          permissionKey: key,
          allowed: true,
        })),
      })
    }
  }

  // Respaldo único: los traslados antes colgaban de inventory.view/manage. Quien ya tenía
  // esos permisos conserva su acceso (roles propios de cada empresa y planes ya guardados).
  // Respaldo único de panel.stats: quien ya podía ver reportes conserva los estadísticos del Panel.
  if (!hadPanelStats) {
    const withReports = await prisma.rolePermission.findMany({
      where: { permissionKey: "reports.view", role: { isSystem: false } },
      select: { organizationId: true, roleId: true, allowed: true },
    })
    for (const rp of withReports) {
      const dup = await prisma.rolePermission.findFirst({ where: { organizationId: rp.organizationId, roleId: rp.roleId, permissionKey: "panel.stats" } })
      if (!dup) await prisma.rolePermission.create({ data: { organizationId: rp.organizationId, roleId: rp.roleId, permissionKey: "panel.stats", allowed: rp.allowed } })
    }
    for (const plan of await prisma.subscriptionPlan.findMany({ select: { id: true, permissions: true } })) {
      if (!Array.isArray(plan.permissions)) continue
      const keys = plan.permissions.map(String)
      if (keys.includes("reports.view") && !keys.includes("panel.stats")) {
        await prisma.subscriptionPlan.update({ where: { id: plan.id }, data: { permissions: [...keys, "panel.stats"] } })
      }
    }
  }
  // Respaldo único de pos.toggle_services: quien ya administraba productos puede activar/desactivar servicios.
  if (!hadToggleServices) {
    const withProducts = await prisma.rolePermission.findMany({
      where: { permissionKey: "products.manage", role: { isSystem: false } },
      select: { organizationId: true, roleId: true, allowed: true },
    })
    for (const rp of withProducts) {
      const dup = await prisma.rolePermission.findFirst({ where: { organizationId: rp.organizationId, roleId: rp.roleId, permissionKey: "pos.toggle_services" } })
      if (!dup) await prisma.rolePermission.create({ data: { organizationId: rp.organizationId, roleId: rp.roleId, permissionKey: "pos.toggle_services", allowed: rp.allowed } })
    }
    for (const plan of await prisma.subscriptionPlan.findMany({ select: { id: true, permissions: true } })) {
      if (!Array.isArray(plan.permissions)) continue
      const keys = plan.permissions.map(String)
      if (!keys.includes("pos.toggle_services") && (keys.includes("products.manage") || keys.includes("pos.use"))) {
        await prisma.subscriptionPlan.update({ where: { id: plan.id }, data: { permissions: [...keys, "pos.toggle_services"] } })
      }
    }
  }
  // Respaldo único de los permisos de verticales (vehículos, lugares, política de citas, llegada, órdenes):
  // quien ya podía hacer lo equivalente en un rol propio lo conserva, y los planes con lista guardada los incluyen.
  if (!hadVerticalPermissions) {
    const MAP: [string, string[]][] = [
      ["customers.view", ["assets.view"]],
      ["customers.manage", ["assets.manage"]],
      ["locations.view", ["stations.view"]],
      ["locations.manage", ["stations.manage"]],
      ["appointments.manage", ["appointments.checkin"]],
      ["settings.manage", ["appointments.policy", "appointments.override", "service_flows.manage"]],
    ]
    const existing = await prisma.rolePermission.findMany({
      where: { permissionKey: { in: MAP.map(([k]) => k) }, role: { isSystem: false } },
      select: { organizationId: true, roleId: true, permissionKey: true, allowed: true },
    })
    for (const rp of existing) {
      for (const next of MAP.find(([k]) => k === rp.permissionKey)?.[1] ?? []) {
        const dup = await prisma.rolePermission.findFirst({ where: { organizationId: rp.organizationId, roleId: rp.roleId, permissionKey: next } })
        if (!dup) await prisma.rolePermission.create({ data: { organizationId: rp.organizationId, roleId: rp.roleId, permissionKey: next, allowed: rp.allowed } })
      }
    }
    const NEW_KEYS = ["appointments.checkin", "appointments.override", "appointments.policy", "assets.view", "assets.manage", "stations.view", "stations.manage", "service_orders.view", "service_orders.manage", "service_flows.manage"]
    for (const plan of await prisma.subscriptionPlan.findMany({ select: { id: true, permissions: true } })) {
      if (!Array.isArray(plan.permissions)) continue
      const keys = plan.permissions.map(String)
      if (!keys.includes("pos.use")) continue
      const next = [...new Set([...keys, ...NEW_KEYS])]
      if (next.length !== keys.length) await prisma.subscriptionPlan.update({ where: { id: plan.id }, data: { permissions: next } })
    }
  }
  // Respaldo único de fidelidad y garantías: antes colgaban de promociones y de usar el POS. Los roles propios de cada
  // empresa y los planes con lista guardada conservan el mismo acceso que ya tenían.
  if (!hadServiceAuthPermissions) {
    // Respaldo único: quien ya aprobaba como supervisor puede autorizar cambios y cancelaciones de servicios, y los
    // planes con lista guardada incluyen los dos permisos (si no, quedarían negados hasta para el propietario).
    const NEW_KEYS = ["services.change_items", "services.cancel"]
    const approvers = await prisma.rolePermission.findMany({
      where: { permissionKey: "supervisor.approve", allowed: true },
      select: { organizationId: true, roleId: true },
    })
    for (const rp of approvers) {
      for (const permissionKey of NEW_KEYS) {
        const dup = await prisma.rolePermission.findFirst({ where: { organizationId: rp.organizationId, roleId: rp.roleId, permissionKey } })
        if (!dup) await prisma.rolePermission.create({ data: { organizationId: rp.organizationId, roleId: rp.roleId, permissionKey, allowed: true } })
      }
    }
    for (const plan of await prisma.subscriptionPlan.findMany({ select: { id: true, permissions: true } })) {
      if (!Array.isArray(plan.permissions)) continue
      const keys = plan.permissions.map(String)
      const next = [...new Set([...keys, ...NEW_KEYS])]
      if (next.length !== keys.length) await prisma.subscriptionPlan.update({ where: { id: plan.id }, data: { permissions: next } })
    }
  }
  if (!hadLoyaltyPermissions) {
    const MAP: [string, string[]][] = [
      ["promotions.view", ["loyalty.view", "warranties.view"]],
      ["promotions.manage", ["loyalty.manage", "warranties.manage"]],
      ["pos.use", ["loyalty.redeem", "warranties.redeem"]],
    ]
    const existing = await prisma.rolePermission.findMany({
      where: { permissionKey: { in: MAP.map(([k]) => k) }, role: { isSystem: false } },
      select: { organizationId: true, roleId: true, permissionKey: true, allowed: true },
    })
    for (const rp of existing) {
      for (const next of MAP.find(([k]) => k === rp.permissionKey)?.[1] ?? []) {
        const dup = await prisma.rolePermission.findFirst({ where: { organizationId: rp.organizationId, roleId: rp.roleId, permissionKey: next } })
        if (!dup) await prisma.rolePermission.create({ data: { organizationId: rp.organizationId, roleId: rp.roleId, permissionKey: next, allowed: rp.allowed } })
      }
    }
    for (const plan of await prisma.subscriptionPlan.findMany({ select: { id: true, permissions: true } })) {
      if (!Array.isArray(plan.permissions)) continue
      const keys = plan.permissions.map(String)
      const next = [...new Set([...keys, ...MAP.filter(([k]) => keys.includes(k)).flatMap(([, add]) => add)])]
      if (next.length !== keys.length) await prisma.subscriptionPlan.update({ where: { id: plan.id }, data: { permissions: next } })
    }
  }
  // Respaldo único de payroll.manage: la nómina colgaba de employees.manage.
  if (!hadPayrollPermission) {
    const withEmployees = await prisma.rolePermission.findMany({
      where: { permissionKey: "employees.manage", role: { isSystem: false } },
      select: { organizationId: true, roleId: true, allowed: true },
    })
    for (const rp of withEmployees) {
      const dup = await prisma.rolePermission.findFirst({ where: { organizationId: rp.organizationId, roleId: rp.roleId, permissionKey: "payroll.manage" } })
      if (!dup) await prisma.rolePermission.create({ data: { organizationId: rp.organizationId, roleId: rp.roleId, permissionKey: "payroll.manage", allowed: rp.allowed } })
    }
    for (const plan of await prisma.subscriptionPlan.findMany({ select: { id: true, permissions: true } })) {
      if (!Array.isArray(plan.permissions)) continue
      const keys = plan.permissions.map(String)
      if (keys.includes("employees.manage") && !keys.includes("payroll.manage")) {
        await prisma.subscriptionPlan.update({ where: { id: plan.id }, data: { permissions: [...keys, "payroll.manage"] } })
      }
    }
  }
  if (!hadTransferPermissions) {
    const MAP: [string, string[]][] = [
      ["inventory.view", ["transfers.view"]],
      ["inventory.manage", ["transfers.request", "transfers.dispatch", "transfers.receive", "transfers.cancel"]],
    ]
    const existing = await prisma.rolePermission.findMany({
      where: { permissionKey: { in: MAP.map(([k]) => k) }, role: { isSystem: false } },
      select: { organizationId: true, roleId: true, permissionKey: true, allowed: true },
    })
    for (const rp of existing) {
      for (const key of MAP.find(([k]) => k === rp.permissionKey)?.[1] ?? []) {
        const dup = await prisma.rolePermission.findFirst({ where: { organizationId: rp.organizationId, roleId: rp.roleId, permissionKey: key } })
        if (!dup) await prisma.rolePermission.create({ data: { organizationId: rp.organizationId, roleId: rp.roleId, permissionKey: key, allowed: rp.allowed } })
      }
    }
    const savedPlans = await prisma.subscriptionPlan.findMany({ select: { id: true, permissions: true } })
    for (const plan of savedPlans) {
      if (!Array.isArray(plan.permissions)) continue
      const keys = plan.permissions.map(String)
      const next = [...new Set([...keys, ...MAP.filter(([k]) => keys.includes(k)).flatMap(([, add]) => add)])]
      if (next.length !== keys.length) await prisma.subscriptionPlan.update({ where: { id: plan.id }, data: { permissions: next } })
    }
  }

  // Gastos: los roles personalizados que ya veían reportes y los que cerraban caja heredan el acceso una sola vez.
  if (!hadExpensePermissions) {
    const MAP: [string, string[]][] = [
      ["reports.view", ["expenses.view"]],
      ["cash.close", ["expenses.manage"]],
    ]
    const existing = await prisma.rolePermission.findMany({
      where: { permissionKey: { in: MAP.map(([k]) => k) }, role: { isSystem: false } },
      select: { organizationId: true, roleId: true, permissionKey: true, allowed: true },
    })
    for (const rp of existing) {
      for (const key of MAP.find(([k]) => k === rp.permissionKey)?.[1] ?? []) {
        const dup = await prisma.rolePermission.findFirst({ where: { organizationId: rp.organizationId, roleId: rp.roleId, permissionKey: key } })
        if (!dup) await prisma.rolePermission.create({ data: { organizationId: rp.organizationId, roleId: rp.roleId, permissionKey: key, allowed: rp.allowed } })
      }
    }
    for (const plan of await prisma.subscriptionPlan.findMany({ select: { id: true, permissions: true } })) {
      if (!Array.isArray(plan.permissions)) continue
      const keys = plan.permissions.map(String)
      const next = [...new Set([...keys, ...MAP.filter(([k]) => keys.includes(k)).flatMap(([, add]) => add)])]
      if (next.length !== keys.length) await prisma.subscriptionPlan.update({ where: { id: plan.id }, data: { permissions: next } })
    }
  }

  // Unidades del sistema
  for (const u of SYSTEM_UNITS) {
    const existing = await prisma.unitOfMeasure.findFirst({
      where: { organizationId: null, abbreviation: u.abbreviation },
    })
    const data = {
      name: u.name,
      type: u.type,
      baseUnit: u.baseUnit,
      conversionFactor: new Prisma.Decimal(u.conversionFactor),
    }
    if (existing) {
      await prisma.unitOfMeasure.update({ where: { id: existing.id }, data })
    } else {
      await prisma.unitOfMeasure.create({
        data: { ...data, abbreviation: u.abbreviation },
      })
    }
  }

  // Menú dinámico (FASE 14.4)
  // Entradas retiradas: Monitoreo ahora es la vista "Tablero" de Pedidos.
  await prisma.menu.deleteMany({ where: { id: { in: ["menu-pedidos-monitoreo"] } } })
  for (const m of SYSTEM_MENUS) {
    await prisma.menu.upsert({
      where: { id: m.id },
      update: {
        parentId: m.parentId,
        type: m.type,
        label: m.label,
        icon: m.icon,
        href: m.href ?? null,
        badge: null,
        badgeVariant: null,
        permissionKey: m.permissionKey ?? null,
        sortOrder: m.sortOrder,
        isActive: true,
      },
      create: {
        id: m.id,
        parentId: m.parentId,
        type: m.type,
        label: m.label,
        icon: m.icon,
        href: m.href ?? null,
        badge: null,
        badgeVariant: null,
        permissionKey: m.permissionKey ?? null,
        sortOrder: m.sortOrder,
        isActive: true,
      },
    })
  }

  const plans = [
    {
      name: "Miscelánea",
      description: "Para una tienda de un solo encargado: vende, controla inventario y atiende clientes.",
      monthlyPrice: 400,
      includedLocations: 1,
      includedEmployees: 1,
      extraLocationPrice: 250,
      extraEmployeePackSize: 5,
      extraEmployeePackPrice: 150,
      sortOrder: 5,
      features: ["Punto de venta", "Panel administrativo", "Portal de clientes", "Inventario", "Compras a proveedores", "Cocina, agenda, reservaciones y entregas", "Reportes PDF y Excel"],
    },
    {
      name: "Esencial",
      description: "Operación inicial para un negocio pequeño.",
      monthlyPrice: 700,
      includedLocations: 1,
      includedEmployees: 5,
      extraLocationPrice: 250,
      extraEmployeePackSize: 5,
      extraEmployeePackPrice: 150,
      sortOrder: 10,
      features: ["Punto de venta", "Panel administrativo", "Portal de clientes", "Inventario", "Compras a proveedores", "Cocina (KDS)", "Agenda de citas", "Reservaciones", "Entregas a domicilio", "Reportes PDF y Excel"],
    },
    {
      name: "Crecimiento",
      description: "Más capacidad para equipos y sucursales en expansión.",
      monthlyPrice: 1500,
      includedLocations: 3,
      includedEmployees: 20,
      extraLocationPrice: 200,
      extraEmployeePackSize: 10,
      extraEmployeePackPrice: 200,
      sortOrder: 20,
      features: ["Todo Esencial", "Crédito y lealtad", "Agenda, reservaciones y KDS según el giro", "Entregas y pagos en línea", "Reportes BI", "Sucursales adicionales"],
    },
    {
      name: "Multi-sucursal",
      description: "Control centralizado para operaciones de mayor escala.",
      monthlyPrice: 3000,
      includedLocations: 10,
      includedEmployees: 75,
      extraLocationPrice: 150,
      extraEmployeePackSize: 25,
      extraEmployeePackPrice: 300,
      sortOrder: 30,
      features: ["Todo Crecimiento", "Operación multi-sucursal", "CEDIS y transferencias", "Roles y permisos avanzados", "Compras y recepciones", "Soporte para equipos amplios"],
    },
  ]
  for (const plan of plans) {
    const saved = await prisma.subscriptionPlan.upsert({
      where: { name: plan.name },
      update: plan,
      create: plan,
      select: { id: true, permissions: true },
    })
    // Permisos incluidos por defecto; si el superAdmin ya los ajustó, se respetan.
    if (saved.permissions === null) {
      const excluded = DEFAULT_PLAN_EXCLUSIONS[plan.name] ?? []
      await prisma.subscriptionPlan.update({
        where: { id: saved.id },
        data: { permissions: PLAN_PERMISSION_KEYS.filter((k) => !excluded.includes(k)) },
      })
    } else if (plan.name === "Esencial" && Array.isArray(saved.permissions)) {
      // Esencial ahora incluye cocina, agenda, reservaciones y entregas.
      const add = ["kds.operate", "appointments.view", "appointments.manage", "reservations.view", "reservations.manage", "delivery.manage"]
      const next = [...new Set([...saved.permissions.map(String), ...add])]
      if (next.length !== saved.permissions.length) await prisma.subscriptionPlan.update({ where: { id: saved.id }, data: { permissions: next } })
    }
  }

  // Kit POS de la landing: se crea por nombre solo si falta, así no pisa lo que edite el superadmin.
  const kitDefaults = [
    { name: "Tablet / Computadora", description: "Para operar tu punto de venta: elige tablet, computadora o las dos.", imageUrl: "/kit/tablet.webp", options: ["Tablet", "Computadora"], internalMinPrice: 3000, sortOrder: 1 },
    { name: "Báscula", description: "Para vender a granel por peso, conectada al punto de venta.", imageUrl: "/kit/bascula.webp", options: null, internalMinPrice: 1500, sortOrder: 2 },
    { name: "Impresora", description: "Tickets de venta en papel térmico.", imageUrl: "/kit/impresora.webp", options: null, internalMinPrice: 400, sortOrder: 3 },
    { name: "Etiquetadora", description: "Etiquetas con código de barras y precio para tus productos.", imageUrl: "/kit/etiquetadora.webp", options: null, internalMinPrice: 400, sortOrder: 4 },
    { name: "Caja registradora", description: "Cajón de dinero que se abre al cobrar.", imageUrl: "/kit/caja.webp", options: null, internalMinPrice: 1300, sortOrder: 5 },
    { name: "Lector de código de barras", description: "Escanea y cobra en segundos.", imageUrl: "/kit/lector.webp", options: null, internalMinPrice: 400, sortOrder: 6 },
  ]
  for (const item of kitDefaults) {
    const exists = await prisma.kitComponent.findFirst({ where: { name: item.name }, select: { id: true } })
    if (!exists) {
      await prisma.kitComponent.create({ data: { ...item, options: item.options ?? undefined } })
    }
  }

  // Empresa de pruebas NESSIK Test (apagar con SEED_NESSIK_TEST=false).
  if (isNessikTestEnabled()) await seedNessikTest()
}

export { SUPERADMIN_EMAIL, SUPERADMIN_PASSWORD, SUPERADMIN_NAME }
