import type React from "react";
import type { StatusTone } from "@/components/base/status-pill";
import { PromotionDescriptionPreview } from "@/components/admin/promotions/description-preview";
import { EXPENSE_CATEGORIES, EXPENSE_CATEGORY_LABELS, EXPENSE_PAID_FROM, EXPENSE_PAID_FROM_LABELS } from "@/lib/expenses/shared";

// FASE 7 — Metadatos de UI para el CRUD genérico del admin (solo lado cliente).
// No importa nada del servidor para poder usarse en componentes "use client".

export type FieldType =
  | "text"
  | "email"
  | "phone"
  | "password"
  | "textarea"
  | "number"
  | "money"
  | "percent"
  | "boolean"
  | "select"
  | "code"
  | "date"
  | "time"
  | "datetime"
  | "multiselect"
  | "image"
  | "gps"
  | "schedule"
  | "address"

export interface SelectOption {
  value: string
  label: string
}

/**
 * Definición de validación Yup simplificada.
 * Cada clave es un método de `yup.StringSchema` o `yup.NumberSchema`.
 * Ejemplo: `{ email: { message: "Correo inválido" }, max: [255, "Máx 255"] }`
 */
export type YupSchemaDef = Record<
  string,
  { message: string } | [number | RegExp, string]
>

export interface CrudField {
  key: string
  label: string
  type: FieldType
  required?: boolean
  placeholder?: string
  help?: string
  /** Leyenda visible debajo del control; `help` permanece en el InfoTooltip. */
  note?: string
  /** Icono Lucide para input/textarea/select (se muestra a la izquierda). */
  icon?: string
  /** Texto descriptivo para boolean (debajo del label). */
  description?: string
  full?: boolean
  options?: SelectOption[]
  /** Módulo CRUD del que se cargan las opciones (p. ej. "categories"). */
  optionsModule?: string
  /** Campo del listado que se usa como valor de la opción. */
  optionValue?: string
  /** Campo del listado que se usa como etiqueta de la opción. */
  optionLabel?: string
  /** Clave de un sub-arreglo dentro de cada fila (p. ej. "variants") para aplanar opciones anidadas. */
  optionNested?: string
  /** Campo del formulario donde se guarda la latitud (para tipo "gps"). */
  latKey?: string
  /** Campo del formulario donde se guarda la longitud (para tipo "gps"). */
  lonKey?: string
  /** Mostrar el campo solo si se cumple la condición. */
  showIf?: (values: Record<string, unknown>) => boolean
  /** Transformar el valor al guardar: "uppercase", "lowercase", "trim". */
  transform?: "uppercase" | "lowercase" | "trim"
  /** Longitud máxima de caracteres (text/textarea). */
  maxLength?: number
  /** Longitud mínima de caracteres (text/textarea). */
  minLength?: number
  /** Definición de validación Yup. Cada clave es un método de Yup StringSchema/NumberSchema. */
  yup?: YupSchemaDef
  /** Valor mínimo numérico (number/money/percent). */
  min?: number
  /** Valor máximo numérico (number/money/percent). */
  max?: number
  /** Imagen: usar zona de arrastre sin recorte (ImageDropzoneField) en vez de Attachment con cropper. */
  dropzone?: boolean
  /** Mensaje de error personalizado para required. */
  requiredMessage?: string
  /** Validaciones adicionales: array de funciones que retornan string | null. */
  validate?: ((
    value: unknown,
    allValues: Record<string, unknown>
  ) => string | null)[]
  /** Valor por defecto explícito (sobreescribe el default vacío). */
  defaultValue?: unknown
}

export interface CrudColumn {
  key: string
  label: string
  type?: "text" | "money" | "percent" | "boolean" | "badge" | "count" | "code" | "datetime" | "points"
  /** Convierte el valor crudo a una etiqueta para los tipos badge/text. */
  displayMap?: Record<string, string>
  /** Tono de la etiqueta por valor (tipo badge): p. ej. { active: "success" }. */
  tones?: Record<string, StatusTone>
}

export interface CrudUiConfig {
  module: string
  title: string
  description: string
  canDelete?: boolean
  searchPlaceholder?: string
  columns: CrudColumn[]
  fields: CrudField[]
  /** Nombre en singular para títulos: "Editar categoría". */
  singular?: string
  /** Id de `lib/glossary.ts` para mostrar «¿Qué significa?» junto al título. */
  glossary?: string
  /** Texto del botón de alta: "Nueva categoría" (respeta el género). */
  newLabel?: string
  /** Columnas que se muestran como línea secundaria bajo el nombre (y salen de la tabla). */
  subtitleKeys?: string[]
  /** Componente renderizado después de los campos del formulario, recibe los valores actuales. */
  afterFields?: (props: { values: Record<string, unknown> }) => React.JSX.Element | null
  beforeFields?: (props: { values: Record<string, unknown> }) => React.JSX.Element | null
}

const UNIT_TYPES: SelectOption[] = [
  { value: "unit", label: "Unidad / Pieza" },
  { value: "weight", label: "Peso" },
  { value: "volume", label: "Volumen" },
  { value: "length", label: "Longitud" },
  { value: "custom", label: "Personalizada" },
]

const BENEFIT_TYPES: SelectOption[] = [
  { value: "percent_off", label: "% de descuento" },
  { value: "amount_off", label: "Descuento en $" },
  { value: "fixed_price", label: "Precio fijo" },
  { value: "buy_x_get_y", label: "Lleva X y paga Y (2x1…)" },
  { value: "free_item", label: "Producto gratis" },
  { value: "next_purchase_coupon", label: "Cupón para próxima compra" },
]

const PROMO_SCOPES: SelectOption[] = [
  { value: "order", label: "Todo el pedido" },
  { value: "category", label: "Categoría" },
  { value: "product", label: "Producto" },
  { value: "variant", label: "Variante" },
]

export const WEEKDAY_OPTIONS: SelectOption[] = [
  { value: "0", label: "Dom" },
  { value: "1", label: "Lun" },
  { value: "2", label: "Mar" },
  { value: "3", label: "Mié" },
  { value: "4", label: "Jue" },
  { value: "5", label: "Vie" },
  { value: "6", label: "Sáb" },
]

export const CRUD_UI: Record<string, CrudUiConfig> = {
  categories: {
    module: "categories",
    title: "Categorías",
    singular: "categoría",
    newLabel: "Nueva categoría",
    description: "Organiza tus productos por categorías.",
    canDelete: true,
    searchPlaceholder: "Buscar por nombre…",
    columns: [
      { key: "name", label: "Nombre" },
      { key: "parentName", label: "Categoría padre", type: "badge" },
      { key: "productCount", label: "Productos", type: "count" },
      { key: "isActive", label: "Estado", type: "boolean" },
    ],
    fields: [
      {
        key: "name",
        icon: "Tag",
        label: "Nombre",
        type: "text",
        required: true,
        placeholder: "Ej. Bebidas",
      },
      {
        key: "parentId",
        label: "Categoría padre",
        type: "select",
        icon: "List",
        optionsModule: "categories",
        optionValue: "id",
        optionLabel: "name",
      },
      {
        key: "imageUrl",
        label: "Imagen",
        type: "image",
        dropzone: true,
        full: true,
        placeholder: "https://…",
      },
      { key: "isActive", label: "Activa", type: "boolean" },
    ],
  },

  units: {
    module: "units",
    glossary: "medidas",
    title: "Unidades de medida",
    singular: "unidad",
    newLabel: "Nueva unidad",
    description: "Unidades para peso, volumen y piezas.",
    canDelete: true,
    searchPlaceholder: "Buscar por nombre o abreviatura…",
    columns: [
      { key: "name", label: "Nombre" },
      { key: "abbreviation", label: "Abreviatura", type: "badge" },
      {
        key: "type",
        label: "Tipo",
        type: "badge",
        displayMap: {
          unit: "Unidad / Pieza",
          weight: "Peso",
          volume: "Volumen",
          length: "Longitud",
          area: "Área",
          custom: "Personalizada",
        },
      },
      { key: "isSystem", label: "Sistema", type: "boolean" },
      { key: "isActive", label: "Estado", type: "boolean" },
    ],
    fields: [
      {
        key: "name",
        icon: "RulerDimensionLine",
        label: "Nombre",
        type: "text",
        required: true,
        placeholder: "Ej. Kilogramo",
      },
      {
        key: "abbreviation",
        label: "Abreviatura",
        type: "text",
        required: true,
        placeholder: "kg",
      },
      {
        key: "type",
        label: "Tipo",
        type: "select",
        icon: "Hash",
        options: UNIT_TYPES,
        required: true,
      },
      {
        key: "baseUnit",
        label: "Unidad base",
        type: "text",
        placeholder: "Ej. g",
      },
      {
        key: "conversionFactor",
        label: "Factor de conversión",
        type: "number",
        placeholder: "1",
      },
      { key: "isActive", label: "Activa", type: "boolean" },
    ],
  },

  customers: {
    module: "customers",
    title: "Clientes",
    singular: "cliente",
    newLabel: "Nuevo cliente",
    subtitleKeys: ["email"],
    description: "Gestiona clientes y puntos de lealtad.",
    canDelete: true,
    searchPlaceholder: "Buscar por nombre, teléfono o nº de cliente…",
    columns: [
      { key: "fullName", label: "Nombre" },
      { key: "customerCode", label: "Nº cliente", type: "code" },
      { key: "phone", label: "Teléfono" },
      { key: "email", label: "Correo" },
      { key: "accessStatus", label: "Acceso al portal", type: "badge", displayMap: { not_invited: "Sin invitación", pending: "Activación pendiente", active: "Activo" }, tones: { not_invited: "neutral", pending: "warning", active: "success" } },
      { key: "points", label: "Puntos", type: "points" },
      { key: "isActive", label: "Estado", type: "boolean" },
    ],
    fields: [
      {
        key: "fullName",
        icon:"UserStar",
        label: "Nombre completo",
        type: "text",
        required: true,
      },
      {
        key: "customerCode",
        icon: "IdCard",
        label: "Nº de cliente",
        type: "text",
        placeholder: "CLI-0001 (auto)",
      },
      {
        key: "phone",
        icon: "Phone",
        label: "Teléfono",
        type: "text",
        placeholder: "5512345678",
        maxLength: 10,
        help: "Opcional. Si lo capturas, usa 10 dígitos.",
        yup: { matches: [/^(?:\d{10})?$/, "Debe contener exactamente 10 dígitos"] },
      },
      {
        key: "email",
        icon: "Mail",
        label: "Correo",
        type: "email",
        placeholder: "cliente@correo.com",
        help: "Se enviará una invitación para confirmar la cuenta y crear una contraseña segura.",
        transform: "lowercase",
        yup: { email: { message: "Ingresa un correo válido" } },
      },
      { key: "points", icon: "Coins", label: "Puntos", type: "number" },
      {
        key: "address",
        icon: "MapPin",
        label: "Dirección",
        type: "address",
        latKey: "latitude",
        lonKey: "longitude",
        full: true,
      },
      { key: "imageUrl", icon: "Image", label: "Foto", type: "image" },
      {
        key: "isActive",
        icon: "CheckCircle",
        label: "Activo",
        type: "boolean",
      },
    ],
  },

  locations: {
    module: "locations",
    title: "Sucursales",
    singular: "sucursal",
    newLabel: "Nueva sucursal",
    subtitleKeys: ["address"],
    description: "Ubicaciones del negocio.",
    canDelete: true,
    searchPlaceholder: "Buscar por nombre, encargado o dirección…",
    columns: [
      { key: "name", label: "Nombre" },
      { key: "code", label: "Código", type: "code" },
      { key: "address", label: "Dirección" },
      { key: "phone", label: "Teléfono" },
      { key: "allowsPickup", label: "Recoge", type: "boolean" },
      { key: "allowsDelivery", label: "Entrega", type: "boolean" },
      { key: "isActive", label: "Estado", type: "boolean" },
    ],
    fields: [
      {
        key: "name",
        icon:"Store",
        label: "Nombre",
        type: "text",
        required: true,
        placeholder: "Ej. Sucursal Centro",
      },
      {
        key: "code",
        icon: "Hash",
        label: "Código",
        type: "text",
        placeholder: "CTR",
        transform: "uppercase",
        maxLength: 10,
        yup: { matches: [/^[A-Z]{1,10}$/, "Solo letras mayúsculas, máx. 10"] },
      },
      {
        key: "address",
        label: "Dirección",
        type: "address",
        latKey: "latitude",
        lonKey: "longitude",
        full: true,
      },
      { key: "managerName", icon: "UserKey", label: "Encargado", type: "text" },
      {
        key: "phone",
        icon: "Phone",
        label: "Teléfono",
        type: "phone",
        maxLength: 10,
        help: "Opcional. Si lo capturas, usa 10 dígitos.",
        yup: { matches: [/^(?:\d{10})?$/, "Debe contener exactamente 10 dígitos"] },
      },
      {
        key: "email",
        icon: "Mail",
        label: "Correo",
        type: "email",
        transform: "lowercase",
        yup: { email: { message: "Ingresa un correo válido" } },
      },
      {
        key: "openingHours",
        icon: "Clock",
        label: "Horario (texto)",
        type: "text",
        placeholder: "Lun–Sáb 8:00–20:00",
        showIf: () => false,
      },
      {
        key: "openingScheduleJson",
        icon: "Clock",
        label: "Horario",
        type: "schedule",
        full: true,
      },
      {
        key: "timezone",
        icon: "Globe",
        label: "Zona horaria",
        type: "text",
        placeholder: "America/Mexico_City",
        defaultValue: "America/Mexico_City",
      },
      {
        key: "notes",
        icon: "FileText",
        label: "Notas",
        type: "textarea",
        full: true,
      },
      {
        key: "imageUrl",
        icon: "ImagePlus",
        label: "Imagen",
        type: "image",
        full: true,
        help: "Si no eliges una imagen, la sucursal usará el logotipo de la empresa. Puedes reemplazarlo cuando lo necesites.",
        note: "Si no agregas una imagen, esta sucursal heredará automáticamente el logotipo de la empresa.",
      },
      {
        key: "allowsPickup",
        icon: "Store",
        label: "Permite recoger en tienda",
        type: "boolean",
        description: "El cliente puede recoger su pedido en esta sucursal",
      },
      {
        key: "allowsDelivery",
        icon: "Truck",
        label: "Permite delivery",
        type: "boolean",
        description: "Se realizan entregas a domicilio desde esta sucursal",
      },
      { key: "isActive", label: "Activa", type: "boolean" },
    ],
  },

  positions: {
    module: "positions",
    glossary: "puestos",
    title: "Puestos",
    singular: "puesto",
    newLabel: "Nuevo puesto",
    subtitleKeys: ["description"],
    description: "Puestos de empleado (cajero, supervisor…).",
    canDelete: true,
    searchPlaceholder: "Buscar por nombre…",
    columns: [
      { key: "name", label: "Nombre" },
      { key: "description", label: "Descripción" },
      { key: "employeeCount", label: "Empleados", type: "count" },
      { key: "isActive", label: "Estado", type: "boolean" },
    ],
    fields: [
      {
        key: "name",
        icon: "BriefcaseBusiness",
        label: "Nombre",
        type: "text",
        required: true,
        placeholder: "Ej. Cajero",
      },
      {
        key: "description",
        label: "Descripción",
        type: "textarea",
        icon: "FileText",
        full: true,
      },
      { key: "isActive", label: "Activo", type: "boolean" },
    ],
  },

  assets: {
    module: "assets",
    title: "Vehículos y fichas",
    singular: "vehículo",
    newLabel: "Nuevo vehículo",
    subtitleKeys: ["customerName"],
    description: "Lo que cada cliente lleva a atender. Un cliente puede tener varios (otro auto, otra ficha de estilo…).",
    canDelete: true,
    searchPlaceholder: "Buscar por placa, marca, modelo o cliente…",
    columns: [
      { key: "label", label: "Nombre" },
      { key: "customerName", label: "Cliente" },
      { key: "reference", label: "Placa / serie" },
      { key: "size", label: "Tamaño" },
      { key: "isActive", label: "Estado", type: "boolean" },
    ],
    fields: [
      {
        key: "customerId",
        label: "Cliente",
        type: "select",
        icon: "User",
        required: true,
        optionsModule: "customers",
        optionValue: "id",
        optionLabel: "fullName",
        full: true,
      },
      {
        key: "kind",
        label: "Tipo",
        type: "select",
        icon: "List",
        options: [
          { value: "vehicle", label: "Vehículo" },
          { value: "profile", label: "Ficha de estilo" },
          { value: "equipment", label: "Equipo" },
          { value: "other", label: "Otro" },
        ],
      },
      { key: "reference", label: "Placa o serie", type: "text", icon: "Hash", placeholder: "Ej. ABC-123-D", maxLength: 40 },
      { key: "brand", label: "Marca", type: "text", icon: "Tag", placeholder: "Ej. Nissan", maxLength: 60 },
      { key: "model", label: "Modelo", type: "text", icon: "Tag", placeholder: "Ej. Tsuru", maxLength: 60 },
      { key: "color", label: "Color", type: "text", icon: "Palette", placeholder: "Ej. Gris", maxLength: 40 },
      {
        key: "size",
        label: "Tamaño",
        type: "text",
        icon: "Ruler",
        placeholder: "Ej. chico, mediano, camioneta",
        maxLength: 40,
        help: "Sirve para elegir el precio del servicio según el tamaño.",
      },
      {
        key: "label",
        label: "Nombre para reconocerlo",
        type: "text",
        icon: "Type",
        placeholder: "Ej. Tsuru gris 2012 (si lo dejas vacío se arma con marca, modelo y color)",
        maxLength: 120,
        full: true,
      },
      { key: "cutSides", label: "Ficha de estilo · Laterales", type: "text", icon: "Scissors", placeholder: "Ej. degradado bajo, máquina 1 a 0", maxLength: 200, help: "Las fichas de estilo (barbería y estética) pasan sus indicaciones a la orden cuando el cliente llega." },
      { key: "cutTop", label: "Ficha de estilo · Parte superior", type: "text", icon: "Scissors", placeholder: "Ej. 4 cm, textura, hacia el frente", maxLength: 200 },
      { key: "cutBeard", label: "Ficha de estilo · Barba y bigote", type: "text", icon: "Scissors", placeholder: "Ej. perfilada, 2 mm", maxLength: 200 },
      { key: "cutExtras", label: "Ficha de estilo · Cejas y detalles", type: "text", icon: "Scissors", placeholder: "Ej. cejas con navaja", maxLength: 200 },
      { key: "cutProducts", label: "Ficha de estilo · Producto de peinado", type: "text", icon: "Scissors", placeholder: "Ej. cera mate", maxLength: 200 },
      { key: "notes", label: "Notas", type: "textarea", icon: "FileText", full: true, placeholder: "Ej. rayón en la puerta derecha" },
      { key: "isActive", label: "Activo", type: "boolean" },
    ],
  },

  stations: {
    module: "stations",
    title: "Bahías y lugares",
    singular: "lugar",
    newLabel: "Nuevo lugar",
    subtitleKeys: ["locationName"],
    description: "El espacio, cajón o carril (o la silla o cabina) donde se atiende. Evita encimar vehículos o citas en el mismo lugar.",
    canDelete: true,
    searchPlaceholder: "Buscar por nombre…",
    columns: [
      { key: "name", label: "Nombre" },
      { key: "locationName", label: "Sucursal" },
      { key: "defaultEmployeeName", label: "Responsable" },
      { key: "isActive", label: "Estado", type: "boolean" },
    ],
    fields: [
      { key: "name", label: "Nombre", type: "text", icon: "Type", required: true, placeholder: "Ej. Bahía 1", maxLength: 80 },
      {
        key: "kind",
        label: "Tipo",
        type: "select",
        icon: "List",
        options: [
          { value: "bay", label: "Bahía" },
          { value: "stall", label: "Cajón" },
          { value: "lane", label: "Carril" },
          { value: "chair", label: "Silla" },
          { value: "booth", label: "Cabina" },
          { value: "other", label: "Otro" },
        ],
      },
      {
        key: "locationId",
        label: "Sucursal",
        type: "select",
        icon: "List",
        optionsModule: "locations",
        optionValue: "id",
        optionLabel: "name",
      },
      {
        key: "defaultEmployeeId",
        label: "Responsable (opcional)",
        type: "select",
        icon: "List",
        optionsModule: "employees",
        optionValue: "id",
        optionLabel: "fullName",
        help: "Empleado que normalmente atiende este lugar.",
      },
      { key: "sortOrder", label: "Orden", type: "number", icon: "ListOrdered", help: "Define cómo se ordenan en el tablero." },
      { key: "isActive", label: "Activo", type: "boolean" },
    ],
  },

  employees: {
    module: "employees",
    title: "Empleados",
    singular: "empleado",
    newLabel: "Nuevo empleado",
    subtitleKeys: ["email"],
    description: "Equipo y accesos de la organización.",
    canDelete: true,
    searchPlaceholder: "Buscar por nombre, nómina, teléfono o correo…",
    columns: [
      { key: "fullName", label: "Nombre" },
      { key: "employeeCode", label: "Nómina", type: "code" },
      {
        key: "role",
        label: "Rol",
        type: "badge",
        displayMap: {
          owner: "Propietario",
          admin: "Admin",
          manager: "Gerente",
          cashier: "Cajero",
        },
      },
      { key: "positionName", label: "Puesto", type: "badge" },
      { key: "locationName", label: "Sucursal", type: "badge" },
      { key: "phone", label: "Teléfono" },
      { key: "email", label: "Correo" },
      { key: "isActive", label: "Estado", type: "boolean" },
    ],
    fields: [
      {
        key: "fullName",
        icon:"UserCog",
        label: "Nombre completo",
        type: "text",
        required: true,
      },
      {
        key: "employeeCode",
        icon: "IdCardLanyard",
        label: "Nº de nómina",
        type: "text",
        required: true,
        placeholder: "EMP-001",
        transform: "uppercase",
        yup: {
          matches: [
            /^[A-Z0-9\-]+$/,
            "Solo letras mayúsculas, números y guiones",
          ],
        },
      },
      {
        key: "roleId",
        label: "Rol",
        type: "select",
        icon: "CheckSquare",
        required: true,
        optionsModule: "roles",
        help: "Se crea una cuenta de usuario para el empleado con este rol de acceso.",
      },
      {
        key: "positionId",
        label: "Puesto",
        type: "select",
        icon: "List",
        optionsModule: "positions",
        optionValue: "id",
        optionLabel: "name",
      },
      {
        key: "locationId",
        label: "Sucursal base",
        type: "select",
        icon: "List",
        optionsModule: "locations",
        optionValue: "id",
        optionLabel: "name",
        help: "Sucursal donde trabaja normalmente el empleado.",
      },
      {
        key: "phone",
        icon: "Phone",
        label: "Teléfono",
        type: "text",
        maxLength: 10,
        yup: { matches: [/^\d{10}$/, "Debe contener exactamente 10 dígitos"] },
      },
      {
        key: "email",
        icon: "Mail",
        label: "Correo",
        type: "email",
        placeholder: "empleado@correo.com",
        help: "Correo de acceso y contraseña inicial: es la misma dirección. Si se deja vacío se genera uno automático y ese será también su contraseña. Indícalo al empleado para que lo cambie en su primer acceso.",
        note: "Este correo será el acceso del empleado. Si lo dejas vacío, el sistema generará uno y lo usará también como contraseña inicial.",
        transform: "lowercase",
        yup: { email: { message: "Ingresa un correo válido" } },
      },
      { key: "imageUrl", icon: "Image", label: "Foto", type: "image" },
      {
        key: "pin",
        icon: "Key",
        label: "PIN de empleado",
        type: "password",
        maxLength: 4,
        help: "Con su número de empleado y este PIN firma sus acciones en un equipo compartido (caja, cocina, servicios, inventario) y, si su rol lo permite, autoriza cambios y cancelaciones.",
        note: "Opcional. 4 números; déjalo vacío para no cambiarlo.",
        yup: { matches: [/^$|^\d{4}$/, "El PIN son 4 números"] },
      },
      {
        key: "salaryType",
        label: "Tipo de salario",
        type: "select",
        icon: "Banknote",
        options: [
          { value: "", label: "No definido" },
          { value: "hourly", label: "Por hora" },
          { value: "daily", label: "Por día" },
          { value: "weekly", label: "Semanal" },
          { value: "monthly", label: "Mensual" },
          { value: "commission", label: "Solo comisión" },
        ],
      },
      {
        key: "salaryAmount",
        label: "Salario / tarifa",
        type: "number",
        icon: "DollarSign",
        placeholder: "0.00",
        help: "Monto según el tipo (por hora, por día, semanal o mensual). Horario, horas extra, festivos y propinas se configuran en Nómina.",
      },
      {
        key: "paymentFrequency",
        label: "Frecuencia de pago",
        type: "select",
        icon: "Calendar",
        options: [
          { value: "weekly", label: "Semanal" },
          { value: "biweekly", label: "Quincenal" },
          { value: "monthly", label: "Mensual" },
        ],
      },
      { key: "isActive", label: "Activo", type: "boolean" },
    ],
  },

  expenses: {
    module: "expenses",
    title: "Gastos",
    singular: "gasto",
    newLabel: "Nuevo gasto",
    description: "Anota lo que gastas (renta, luz, mercancía, retiros de caja). Es opcional: sirve para saber tu ganancia real.",
    canDelete: true,
    searchPlaceholder: "Buscar por concepto o proveedor…",
    subtitleKeys: ["supplierName"],
    columns: [
      { key: "description", label: "Concepto" },
      { key: "dateLabel", label: "Fecha" },
      { key: "category", label: "Categoría", type: "badge", displayMap: EXPENSE_CATEGORY_LABELS },
      { key: "amount", label: "Monto", type: "money" },
      { key: "paidFrom", label: "Salió de", type: "badge", displayMap: EXPENSE_PAID_FROM_LABELS },
      { key: "locationName", label: "Sucursal", type: "badge" },
      { key: "isActive", label: "Estado", type: "boolean" },
    ],
    fields: [
      {
        key: "description",
        label: "¿En qué se gastó?",
        type: "text",
        required: true,
        placeholder: "Ej. Pago de luz de octubre",
        icon: "FileText",
        maxLength: 190,
        full: true,
      },
      { key: "amount", label: "Monto ($)", type: "money", required: true, min: 0, icon: "DollarSign" },
      { key: "expenseDate", label: "Fecha", type: "date", required: true, icon: "Calendar" },
      {
        key: "category",
        label: "Categoría",
        type: "select",
        icon: "Tags",
        options: EXPENSE_CATEGORIES.map((c) => ({ value: c.value, label: c.label })),
        required: true,
      },
      {
        key: "paidFrom",
        label: "¿De dónde salió el dinero?",
        type: "select",
        icon: "Wallet",
        options: EXPENSE_PAID_FROM.map((c) => ({ value: c.value, label: c.label })),
        help: "Si sale de la caja abierta, se descuenta del efectivo esperado en el corte. No se puede cambiar después.",
        required: true,
      },
      {
        key: "locationId",
        label: "Sucursal",
        type: "select",
        icon: "MapPin",
        optionsModule: "locations",
        optionValue: "id",
        optionLabel: "name",
        help: "Opcional; sirve para ver la ganancia por sucursal.",
      },
      { key: "supplierName", label: "Proveedor o a quién se pagó", type: "text", icon: "Store", maxLength: 190 },
      { key: "receiptUrl", label: "Foto del comprobante", type: "image", icon: "Receipt", full: true },
      { key: "notes", label: "Notas", type: "textarea", icon: "FileText", full: true },
    ],
  },

  cashRegisters: {
    module: "cashRegisters",
    title: "Cajas",
    singular: "caja",
    newLabel: "Nueva caja",
    description: "Cajas registradoras por sucursal.",
    canDelete: true,
    searchPlaceholder: "Buscar por nombre…",
    columns: [
      { key: "name", label: "Nombre" },
      { key: "locationName", label: "Sucursal", type: "badge" },
      { key: "folioPrefix", label: "Prefijo", type: "code" },
      { key: "isActive", label: "Estado", type: "boolean" },
    ],
    fields: [
      {
        key: "name",
        icon: "HandCoins",
        label: "Nombre",
        type: "text",
        required: true,
        placeholder: "Ej. Caja 1",
      },
      {
        key: "locationId",
        label: "Sucursal",
        type: "select",
        icon: "List",
        optionsModule: "locations",
        optionValue: "id",
        optionLabel: "name",
        required: true,
      },
      {
        key: "folioPrefix",
        label: "Prefijo de folio",
        type: "text",
        help: "Se actualiza automáticamente con el código de la sucursal y la abreviación del nombre de la caja (ej. CTR-CP).",
        transform: "uppercase",
        maxLength: 10,
        yup: {
          matches: [
            /^[A-Z0-9\-]{1,10}$/,
            "Solo letras mayúsculas, números y guiones, máx. 10",
          ],
        },
      },
      { key: "isActive", label: "Activa", type: "boolean" },
    ],
  },

  cedis: {
    module: "cedis",
    glossary: "cedis",
    title: "CEDIS",
    singular: "CEDIS",
    newLabel: "Nuevo CEDIS",
    subtitleKeys: ["address"],
    description: "Centros de distribución.",
    canDelete: true,
    searchPlaceholder: "Buscar por nombre, encargado o dirección…",
    columns: [
      { key: "name", label: "Nombre" },
      { key: "code", label: "Código", type: "code" },
      { key: "address", label: "Dirección" },
      { key: "managerName", label: "Encargado" },
      { key: "phone", label: "Teléfono" },
      { key: "isActive", label: "Estado", type: "boolean" },
    ],
    fields: [
      {
        key: "name",
        icon: "Warehouse",
        label: "Nombre",
        type: "text",
        required: true,
        placeholder: "Ej. CEDIS Norte",
      },
      {
        key: "code",
        icon: "Key",
        label: "Código",
        type: "text",
        placeholder: "CDN",
      },
      {
        key: "address",
        icon: "MapPin",
        label: "Dirección",
        type: "address",
        latKey: "latitude",
        lonKey: "longitude",
        full: true,
      },
      { key: "managerName", icon: "UserKey", label: "Encargado", type: "text" },
      {
        key: "phone",
        icon: "Phone",
        label: "Teléfono",
        type: "text",
        maxLength: 10,
        yup: { matches: [/^\d{10}$/, "Debe contener exactamente 10 dígitos"] },
      },
      {
        key: "email",
        icon: "Mail",
        label: "Correo",
        type: "email",
        transform: "lowercase",
        yup: { email: { message: "Ingresa un correo válido" } },
      },
      {
        key: "openingHours",
        icon: "Clock",
        label: "Horario (texto)",
        type: "text",
        placeholder: "Lun-Sab 8:00-20:00",
        showIf: () => false,
      },
      {
        key: "openingScheduleJson",
        icon: "Clock",
        label: "Horario",
        type: "schedule",
        full: true,
      },
      {
        key: "timezone",
        icon: "Globe",
        label: "Zona horaria",
        type: "text",
        placeholder: "America/Mexico_City",
        defaultValue: "America/Mexico_City",
      },
      {
        key: "notes",
        icon: "FileText",
        label: "Notas",
        type: "textarea",
        full: true,
      },
      {
        key: "imageUrl",
        icon: "Image",
        label: "Imagen",
        type: "image",
        // full: true,
      },
      {
        key: "isActive",
        icon: "CheckCircle",
        label: "Activo",
        type: "boolean",
      },
    ],
  },

  promotions: {
    module: "promotions",
    title: "Promociones",
    singular: "promoción",
    newLabel: "Nueva promoción",
    description: "Ofertas, descuentos y cupones.",
    canDelete: true,
    searchPlaceholder: "Buscar por nombre o código de cupón…",
    columns: [
      { key: "name", label: "Nombre" },
      {
        key: "benefit",
        label: "Beneficio",
        type: "badge",
        displayMap: {
          percent_off: "% de descuento",
          amount_off: "Descuento en $",
          fixed_price: "Precio fijo",
          buy_x_get_y: "Lleva X paga Y",
          free_item: "Producto gratis",
          next_purchase_coupon: "Cupón próxima compra",
        },
      },
      {
        key: "scope",
        label: "Alcance",
        type: "badge",
        displayMap: {
          order: "Pedido",
          category: "Categoría",
          product: "Producto",
          variant: "Variante",
        },
      },
      { key: "couponCode", label: "Cupón", type: "code" },
      { key: "usesCount", label: "Usos", type: "count" },
      { key: "isActive", label: "Estado", type: "boolean" },
    ],
    fields: [
      {
        key: "name",
        label: "Nombre",
        type: "text",
        required: true,
        placeholder: "Ej. 2x1 en bebidas",
        full: true,
      },
      {
        key: "description",
        label: "Descripción",
        type: "textarea",
        icon: "FileText",
        full: true,
      },
      // descriptionFinal se genera automáticamente y se muestra como preview (afterFields).
      {
        key: "benefit",
        label: "Tipo de beneficio",
        type: "select",
        icon: "CheckSquare",
        options: BENEFIT_TYPES,
        required: true,
      },
      {
        key: "scope",
        label: "Alcance",
        type: "select",
        icon: "List",
        options: PROMO_SCOPES,
        required: true,
      },
      {
        key: "value",
        label: "Valor del beneficio",
        type: "number",
        full: true,
        help: "Porcentaje (0–100), cantidad en $ o precio fijo según el tipo de beneficio.",
      },
      {
        key: "buyQuantity",
        label: "Lleva X (total del paquete)",
        type: "number",
        help: "Ejemplo 2x1: escribe 2. Cada grupo de 2 productos forma un paquete promocional.",
        showIf: (v) => v.benefit === "buy_x_get_y",
      },
      {
        key: "getQuantity",
        label: "Unidades gratis del paquete",
        type: "number",
        help: "Ejemplo 2x1: escribe 1. En cada paquete de 2, una unidad será gratuita.",
        showIf: (v) => v.benefit === "buy_x_get_y",
      },
      { key: "minAmount", label: "Mínimo de compra ($)", type: "money" },
      { key: "minQuantity", label: "Mínimo de piezas", type: "number" },
      {
        key: "couponCode",
        icon: "Ticket",
        label: "Código de cupón",
        type: "text",
        full: true,
        help: "Si aplicas, el cajero lo teclea; no se aplica automáticamente.",
      },
      {
        key: "requiresCustomer",
        label: "Requiere cliente registrado",
        type: "boolean",
        description: "El cliente debe tener cuenta para usar esta promoción",
      },
      {
        key: "priority",
        label: "Prioridad",
        type: "number",
        help: "Menor número = mayor prioridad.",
      },
      {
        key: "exclusive",
        label: "Exclusiva",
        type: "boolean",
        help: "Si aplica, bloquea las demás promociones.",
        description: "Bloquea otras promociones activas",
      },
      { key: "maxUses", label: "Uso máximo (total)", type: "number" },
      {
        key: "maxUsesPerCustomer",
        label: "Uso máximo por cliente",
        type: "number",
      },
      { key: "startsAt", label: "Inicio", type: "datetime", full: true },
      { key: "endsAt", label: "Fin", type: "datetime", full: true },
      {
        key: "weekdays",
        label: "Días de la semana",
        type: "multiselect",
        options: WEEKDAY_OPTIONS,
        full: true,
      },
      { key: "startTime", label: "Desde (hora)", type: "time" },
      { key: "endTime", label: "Hasta (hora)", type: "time" },
      {
        key: "targetLocations",
        label: "Sucursales",
        type: "multiselect",
        optionsModule: "locations",
        optionValue: "id",
        optionLabel: "name",
        full: true,
        help: "Vacío = todas.",
      },
      {
        key: "targetCategories",
        label: "Categorías",
        type: "multiselect",
        optionsModule: "categories",
        optionValue: "id",
        optionLabel: "name",
        full: true,
        showIf: (v) => v.scope === "category",
      },
      {
        key: "targetProducts",
        label: "Productos",
        type: "multiselect",
        optionsModule: "products",
        optionValue: "id",
        optionLabel: "name",
        full: true,
        showIf: (v) => v.scope === "product",
      },
      {
        key: "targetVariants",
        label: "Variantes",
        type: "multiselect",
        optionsModule: "products",
        optionNested: "variants",
        optionValue: "id",
        optionLabel: "name",
        full: true,
        showIf: (v) => v.scope === "variant",
      },
      {
        key: "rewardVariants",
        label: "Variante que se regala",
        type: "multiselect",
        optionsModule: "products",
        optionNested: "variants",
        optionValue: "id",
        optionLabel: "name",
        full: true,
        showIf: (v) => v.benefit === "free_item",
      },
      { key: "imageUrl", label: "Imagen", type: "image" },
      { key: "isActive", label: "Activa", type: "boolean" },
    ],
    afterFields: PromotionDescriptionPreview,
    beforeFields: PromotionDescriptionPreview,

  },
}

/** Formulario homologado usado dentro del flujo documental de compras. */
export const SUPPLIER_FORM_CONFIG: CrudUiConfig = {
  module: "purchasing-suppliers",
  title: "Proveedor",
  description: "Datos comerciales y condiciones habituales del proveedor.",
  columns: [],
  fields: [
    { key: "businessName", label: "Razón social", type: "text", icon: "Building2", required: true, requiredMessage: "Ingresa la razón social", transform: "trim" },
    { key: "tradeName", label: "Nombre comercial", type: "text", icon: "Store", transform: "trim" },
    { key: "taxId", label: "RFC", type: "text", icon: "FileText", transform: "uppercase", maxLength: 13 },
    { key: "contactName", label: "Persona de contacto", type: "text", icon: "UserRound", transform: "trim" },
    { key: "email", label: "Correo", type: "email", icon: "Mail", transform: "lowercase", yup: { email: { message: "Ingresa un correo válido" } } },
    { key: "phone", label: "Teléfono", type: "phone", icon: "Phone" },
    { key: "paymentTerms", label: "Condiciones de pago", type: "text", icon: "CalendarDays", placeholder: "Ej. Crédito a 30 días" },
    { key: "leadTimeDays", label: "Tiempo de entrega (días)", type: "number", icon: "Truck", min: 0, defaultValue: 0 },
    { key: "address", label: "Dirección", type: "address", icon: "MapPin", full: true },
    { key: "notes", label: "Notas", type: "textarea", icon: "NotebookPen", full: true, maxLength: 1000 },
    { key: "isActive", label: "Proveedor activo", type: "boolean", icon: "ToggleLeft", defaultValue: true, description: "Los proveedores inactivos se conservan en el historial, pero no aparecen para nuevas compras." },
  ],
}

export function getCrudUi(module: string): CrudUiConfig | undefined {
  return CRUD_UI[module]
}

export const CRUD_PRODUCTS_TITLE = {
  module: "products",
  title: "Productos",
  description: "Catálogo de productos del POS.",
  searchPlaceholder: "Buscar por nombre o SKU…",
} as const
