// Mensaje del ticket por WhatsApp: plantilla editable en «Datos de la empresa» y armado del enlace wa.me.
// Sin dependencias de servidor: lo usan el formulario de la empresa y el diálogo de envío.

export const TICKET_MESSAGE_FIELDS = ["cliente", "negocio", "folio", "total", "enlace"] as const
export type TicketMessageValues = Record<(typeof TICKET_MESSAGE_FIELDS)[number], string>

export const DEFAULT_TICKET_WHATSAPP_MESSAGE = `¡Hola {cliente}! 👋

Gracias por tu compra en *{negocio}* 💛
Aquí tienes tu ticket *{folio}* por un total de *{total}*:
{enlace}

Fue un gusto atenderte. ¡Te esperamos pronto! ✨`

export const TICKET_MESSAGE_MAX = 1000

/** Sustituye {cliente}, {negocio}, {folio}, {total} y {enlace}; si no hay cliente, deja «¡Hola!». */
export function fillTicketMessage(template: string, values: TicketMessageValues): string {
  let text = template
  if (!values.cliente) text = text.replace(/[ \t]*\{cliente\}/g, "")
  for (const key of TICKET_MESSAGE_FIELDS) text = text.split(`{${key}}`).join(values[key])
  // Si la plantilla no incluye el enlace, se agrega al final para que el ticket siempre llegue.
  if (!template.includes("{enlace}") && values.enlace) text = `${text.trimEnd()}\n\n${values.enlace}`
  return text.trim()
}

/**
 * Número para wa.me: solo dígitos con lada de país. Un número de 10 dígitos se toma como
 * México (52); uno que ya trae lada (11 a 15 dígitos) se deja igual. Vacío si no es válido.
 */
export function whatsappNumber(phone: string): string {
  const digits = phone.replace(/\D/g, "")
  if (digits.length === 10) return `52${digits}`
  return digits.length >= 11 && digits.length <= 15 ? digits : ""
}

/** Enlace «click to chat»: abre la app (o WhatsApp Web en computadora) con el mensaje escrito. */
export function whatsappSendUrl(phone: string, message: string): string {
  return `https://wa.me/${whatsappNumber(phone)}?text=${encodeURIComponent(message)}`
}
