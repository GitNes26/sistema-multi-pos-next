import type { LucideIcon } from "lucide-react";
import {
  Armchair,
  BarChart3,
  Banknote,
  Bike,
  BellRing,
  Boxes,
  Briefcase,
  CalendarDays,
  CalendarRange,
  Car,
  LayoutGrid,
  MonitorPlay,
  HandCoins,
  Building2,
  ChefHat,
  ClipboardList,
  CreditCard,
  Landmark,
  LayoutDashboard,
  MapPin,
  Megaphone,
  Menu,
  Package,
  Puzzle,
  Palette,
  Percent,
  Gift,
  Wand2,
  Ruler,
  Settings,
  ShieldCheck,
  BadgeDollarSign,
  ShoppingCart,
  Sparkles,
  Tags,
  TrendingUp,
  Truck,
  UserCog,
  Users,
  Warehouse,
} from "lucide-react";
import type { Session } from "next-auth";
import { hasPermission, isSuperadminOnlyPermission } from "@/lib/auth/permissions";
import type { PermissionKey } from "@/lib/auth/permission-keys";
import type { MenuNode } from "@/lib/menus/server";
import { resolveMenuIcon } from "@/lib/menu-icons";
import type { FeatureKey } from "@/lib/features";
import { NAV_HREF_TO_FEATURE, isFeatureEnabled } from "@/lib/features";
import type { BusinessMode } from "@/lib/auth/options";

// FASE 5.11 + FASE 14 — Rutas + íconos + permisos definidos UNA sola vez.
// Sidebar, BottomBar y Drawer consumen esta especificación (fallback hardcoded)
// o el árbol dinámico de BD (useMenus → menuTreeToSections).

export interface NavItem {
  href?: string;
  label: string;
  icon: LucideIcon;
  permission?: PermissionKey;
  /** Feature flag key: si se define, el item solo se muestra si el feature está habilitado */
  feature?: FeatureKey;
  match?: RegExp;
  badge?: string;
  badgeVariant?: string;
  children?: NavItem[];
}

export interface NavSection {
  title?: string;
  items: NavItem[];
}

export const NAV_SECTIONS: NavSection[] = [
  {
    title: "Principal",
    items: [
      { href: "/admin", label: "Panel", icon: LayoutDashboard },
      {
        href: "/admin/sales",
        label: "Ventas",
        icon: ShoppingCart,
        permission: "sales.view",
      },
      {
        href: "/admin/profit",
        label: "Ganancias",
        icon: TrendingUp,
        permission: "expenses.view",
      },
      {
        href: "/admin/reports",
        label: "Reportes",
        icon: BarChart3,
        permission: "reports.view",
      },
      {
        href: "/admin/notifications",
        label: "Notificaciones",
        icon: BellRing,
      },
    ],
  },
  {
    title: "Catálogos",
    items: [
      {
        href: "/admin/products",
        label: "Productos",
        icon: Package,
        permission: "products.view",
      },
      {
        href: "/admin/categories",
        label: "Categorías",
        icon: Tags,
        permission: "categories.manage",
      },
      {
        href: "/admin/units",
        label: "Medidas",
        icon: Ruler,
        permission: "products.manage",
      },
      {
        href: "/admin/customers",
        label: "Clientes",
        icon: Users,
        permission: "customers.view",
      },
      {
        href: "/admin/employees",
        label: "Empleados",
        icon: UserCog,
        permission: "employees.view",
      },
      {
        href: "/admin/positions",
        label: "Puestos",
        icon: Briefcase,
        permission: "employees.view",
      },
      {
        href: "/admin/payroll",
        label: "Nómina",
        icon: HandCoins,
        permission: "payroll.manage",
      },
      {
        href: "/admin/combos",
        label: "Combos",
        icon: Puzzle,
        permission: "products.manage",
        feature: "combos",
      },
      {
        href: "/admin/promotions",
        label: "Promociones",
        icon: Percent,
        permission: "promotions.view",
      },
      {
        href: "/admin/loyalty-programs",
        label: "Fidelidad",
        icon: Gift,
        permission: "loyalty.view",
        feature: "loyalty_programs",
      },
      {
        href: "/admin/warranties",
        label: "Garantías",
        icon: ShieldCheck,
        permission: "warranties.view",
        feature: "warranties",
      },
      {
        href: "/admin/publications",
        label: "Publicaciones",
        icon: Megaphone,
        permission: "publications.manage",
      },
    ],
  },
  {
    title: "Operación",
    items: [
      {
        href: "/admin/inventory",
        label: "Inventario",
        icon: Boxes,
        permission: "inventory.view",
        feature: "inventory",
      },
      {
        href: "/admin/purchasing",
        label: "Proveedores y compras",
        icon: Truck,
        permission: "purchasing.view",
      },
      {
        href: "/admin/expenses",
        label: "Gastos",
        icon: HandCoins,
        permission: "expenses.view",
      },
      {
        href: "/admin/locations",
        label: "Sucursales",
        icon: MapPin,
        permission: "locations.view",
      },
      {
        href: "/admin/cashRegisters",
        label: "Cajas",
        icon: Banknote,
        permission: "locations.view",
      },
      {
        href: "/admin/orders",
        label: "Pedidos",
        icon: ClipboardList,
        permission: "orders.view",
      },
      {
        href: "/admin/credits",
        label: "Crédito",
        icon: Landmark,
        permission: "orders.view",
        feature: "credit",
      },
      {
        href: "/admin/cedis",
        label: "CEDIS",
        icon: Warehouse,
        permission: "cedis.manage",
        feature: "cedis",
      },
      {
        href: "/admin/tables",
        label: "Mesas",
        icon: Armchair,
        permission: "locations.view",
        feature: "tables",
      },
      {
        href: "/kds",
        label: "Cocina (KDS)",
        icon: ChefHat,
        permission: "orders.view",
        feature: "kds",
      },
      {
        href: "/agenda",
        label: "Agenda de citas",
        icon: CalendarDays,
        permission: "appointments.view",
        feature: "appointments",
      },
      {
        href: "/admin/service-orders",
        label: "Órdenes de servicio",
        icon: ClipboardList,
        permission: "service_orders.view",
        feature: "service_orders",
      },
      {
        href: "/turnos",
        label: "Pantalla de turnos",
        icon: MonitorPlay,
        permission: "service_orders.view",
        feature: "service_orders",
      },
      {
        href: "/admin/assets",
        label: "Vehículos y fichas",
        icon: Car,
        permission: "assets.view",
        feature: "assets",
      },
      {
        href: "/admin/stations",
        label: "Bahías y lugares",
        icon: LayoutGrid,
        permission: "stations.view",
        feature: "stations",
      },
      {
        href: "/reservaciones",
        label: "Reservaciones",
        icon: CalendarRange,
        permission: "reservations.view",
        feature: "reservations",
      },
      {
        href: "/repartidor",
        label: "Mis entregas (repartidor)",
        icon: Bike,
        permission: "delivery.manage",
      },
    ],
  },
  {
    title: "Ajustes",
    items: [
      {
        href: "/admin/settings/appearance",
        label: "Apariencia",
        icon: Palette,
        permission: "settings.manage",
      },
      {
        href: "/admin/settings/company",
        label: "Empresa",
        icon: Building2,
        permission: "settings.manage",
      },
      {
        href: "/admin/settings/loyalty",
        label: "Lealtad",
        icon: Sparkles,
        permission: "settings.manage",
      },
      {
        href: "/admin/settings/templates",
        label: "Plantillas",
        icon: Wand2,
        permission: "settings.manage",
      },
      {
        href: "/admin/settings/supervisor",
        label: "Supervisor",
        icon: ShieldCheck,
        permission: "supervisor.approve",
      },
      {
        href: "/admin/settings/payments",
        label: "Pagos",
        icon: CreditCard,
        permission: "settings.manage",
      },
      {
        href: "/admin/settings/delivery-policy",
        label: "Entrega",
        icon: Truck,
        permission: "settings.manage",
      },
      {
        href: "/admin/settings/credit-policy",
        label: "Crédito",
        icon: Landmark,
        permission: "settings.manage",
      },
      {
        href: "/admin/settings",
        label: "Ajustes",
        icon: Settings,
        permission: "settings.manage",
      },
      {
        href: "/admin/settings/my-plan",
        label: "Mi plan",
        icon: BadgeDollarSign,
        permission: "settings.manage",
      },
      {
        href: "/admin/settings/users",
        label: "Usuarios y permisos",
        icon: ShieldCheck,
        permission: "users.manage",
      },
    ],
  },
  {
    // Exclusivo del superadministrador: administra todas las empresas.
    title: "Plataforma",
    items: [
      {
        href: "/admin/settings/organizations",
        label: "Organizaciones y roles",
        icon: Building2,
        permission: "organizations.manage",
      },
      {
        href: "/admin/settings/subscriptions",
        label: "Control de suscripciones",
        icon: ShieldCheck,
        permission: "organizations.manage",
      },
      {
        href: "/admin/settings/plans",
        label: "Planes del sistema",
        icon: BadgeDollarSign,
        permission: "organizations.manage",
      },
      {
        href: "/admin/settings/kit",
        label: "Kit POS",
        icon: Boxes,
        permission: "kit.manage",
      },
      {
        href: "/admin/settings/menus",
        label: "Menú",
        icon: Menu,
        permission: "organizations.manage",
      },
    ],
  },
];

/** Items principales para la BottomTabBar móvil (5.6). */
export const BOTTOM_NAV: NavItem[] = [
  { href: "/admin", label: "Panel", icon: LayoutDashboard },
  {
    href: "/admin/sales",
    label: "Ventas",
    icon: ShoppingCart,
    permission: "sales.view",
  },
  { href: "/pos", label: "POS", icon: Boxes },
  {
    href: "/admin/customers",
    label: "Clientes",
    icon: Users,
    permission: "customers.view",
  },
  {
    href: "/admin/settings",
    label: "Ajustes",
    icon: Settings,
    permission: "settings.manage",
  },
];

/** Perfil mínimo de sesión que usan los filtros de navegación en cliente. */
export interface NavUser {
  user?: {
    role?: string | null;
    permissions?: PermissionKey[];
    planDenied?: PermissionKey[];
  } | null;
}

function navUserHasPermission(
  navUser: NavUser | null,
  permission?: PermissionKey
): boolean {
  if (!permission) return true;
  if (!navUser?.user) return false;
  const { role, permissions, planDenied } = navUser.user;
  if (isSuperadminOnlyPermission(permission)) return role === "superadmin";
  if (role !== "superadmin" && planDenied?.includes(permission)) return false;
  if (role === "superadmin" || role === "owner" || role === "admin") return true;
  return permissions?.includes(permission) ?? false;
}

function navUserCanSeeItem(navUser: NavUser | null, item: NavItem): boolean {
  if (item.href === "/admin/settings/menus" && navUser?.user?.role !== "superadmin") return false;
  return navUserHasPermission(navUser, item.permission);
}

/** Filtra secciones según permisos de la sesión (server-side). */
export function filterNavSections(
  session: Session | null,
  sections: NavSection[] = NAV_SECTIONS
): NavSection[] {
  return sections
    .map((section) => ({
      ...section,
      items: section.items.filter(
        (item) => (item.href !== "/admin/settings/menus" || session?.user?.role === "superadmin") && (!item.permission || hasPermission(session, item.permission))
      ),
    }))
    .filter((section) => section.items.length > 0);
}

/** Igual que filterNavSections pero en cliente (los iconos viven del lado cliente). */
export function filterNavSectionsByUser(
  navUser: NavUser | null,
  sections: NavSection[] = NAV_SECTIONS
): NavSection[] {
  return sections
    .map((section) => ({
      ...section,
      items: section.items.filter((item) =>
        navUserCanSeeItem(navUser, item)
      ),
    }))
    .filter((section) => section.items.length > 0);
}

// ── BusinessMode Filtering ────────────────────────────────────────

/** Filtra items de nav por businessMode usando los feature flags. */
function navItemHasFeature(item: NavItem, mode: BusinessMode): boolean {
  // If no feature key is set, the item is always visible
  if (!item.feature) return true;
  return isFeatureEnabled(item.feature, mode);
}

/** Filtra secciones de nav por permisos Y businessMode (server-side). */
export function filterNavSectionsByFeature(
  mode: BusinessMode,
  sections: NavSection[] = NAV_SECTIONS
): NavSection[] {
  return sections
    .map((section) => ({
      ...section,
      items: section.items.filter((item) => navItemHasFeature(item, mode)),
    }))
    .filter((section) => section.items.length > 0);
}

/** Filtra por permisos + businessMode (cliente-side, iconos vivos). */
export function filterNavSectionsByUserAndFeature(
  navUser: NavUser | null,
  mode: BusinessMode,
  sections: NavSection[] = NAV_SECTIONS
): NavSection[] {
  return sections
    .map((section) => ({
      ...section,
      items: section.items.filter(
        (item) =>
          navUserCanSeeItem(navUser, item) &&
          navItemHasFeature(item, mode)
      ),
    }))
    .filter((section) => section.items.length > 0);
}

/** Check if a nav href is available for the given businessMode. */
export function isNavHrefEnabled(href: string, mode: BusinessMode): boolean {
  const feature = NAV_HREF_TO_FEATURE[href];
  if (!feature) return true; // No feature mapping = always visible
  return isFeatureEnabled(feature, mode);
}

export function filterNavItems(
  navUser: NavUser | null,
  items: NavItem[]
): NavItem[] {
  return items.filter((item) => navUserCanSeeItem(navUser, item));
}

/** ¿La ruta actual coincide con el item? (considera hijos) */
export function isNavActive(item: NavItem, pathname: string): boolean {
  if (item.match) return item.match.test(pathname);
  if (item.children?.length) {
    if (item.children.some((c) => isNavActive(c, pathname))) return true;
  }
  if (!item.href) return false;
  if (item.href === "/admin") return pathname === "/admin";
  if (pathname === item.href) return true;
  if (!pathname.startsWith(`${item.href}/`)) return false;
  // /admin/reports no debe marcarse activo en /admin/reports/bi si "BI" es
  // su propio item: gana la ruta registrada más específica.
  const href = item.href;
  for (const other of knownHrefs()) {
    if (other !== href && other.startsWith(`${href}/`) && (pathname === other || pathname.startsWith(`${other}/`))) return false;
  }
  return true;
}

// Rutas del menú conocidas (fallback + las que llegan de la BD).
const KNOWN_HREFS = new Set<string>();
function collectHrefs(items: NavItem[]) {
  for (const it of items) {
    if (it.href) KNOWN_HREFS.add(it.href);
    if (it.children?.length) collectHrefs(it.children);
  }
}
function knownHrefs() {
  if (KNOWN_HREFS.size === 0) for (const section of NAV_SECTIONS) collectHrefs(section.items);
  return KNOWN_HREFS;
}

/** Convierte el árbol de BD (MenuNode) a NavSection[] con íconos resueltos. */
function mapMenuItem(n: MenuNode): NavItem {
  if (n.href) knownHrefs().add(n.href);
  return {
    href: n.href ?? undefined,
    label: n.label,
    icon: resolveMenuIcon(n.icon),
    permission: (n.permissionKey as PermissionKey | null) ?? undefined,
    badge: n.badge ?? undefined,
    badgeVariant: n.badgeVariant ?? undefined,
    children: n.children.length ? n.children.map(mapMenuItem) : undefined,
  };
}

export function menuTreeToSections(tree: MenuNode[]): NavSection[] {
  return tree.map((n) => {
    if (n.type === "section") {
      return { title: n.label, items: n.children.map(mapMenuItem) };
    }
    return { items: [mapMenuItem(n)] };
  });
}

/** Aplana los items (con href) del árbol para la BottomTabBar. */
export function menuTreeToBottomItems(tree: MenuNode[], limit = 5): NavItem[] {
  const out: NavItem[] = [];
  const walk = (nodes: MenuNode[]) => {
    for (const n of nodes) {
      if (n.type === "item" && n.href) {
        out.push(mapMenuItem(n));
        if (out.length >= limit) return;
      }
      walk(n.children);
      if (out.length >= limit) return;
    }
  };
  walk(tree);
  return out.slice(0, limit);
}
