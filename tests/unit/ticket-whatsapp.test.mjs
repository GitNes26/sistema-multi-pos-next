import test from "node:test"
import assert from "node:assert/strict"
import { DEFAULT_TICKET_WHATSAPP_MESSAGE, fillTicketMessage, whatsappNumber, whatsappSendUrl } from "../../src/lib/pos/ticket-whatsapp.ts"

const values = { cliente: "Ana", negocio: "Café Luna", folio: "#15", total: "$120.00", enlace: "https://x.test/api/public/ticket/abc" }

test("el mensaje predeterminado sustituye todos los datos", () => {
  const text = fillTicketMessage(DEFAULT_TICKET_WHATSAPP_MESSAGE, values)
  for (const v of Object.values(values)) assert.ok(text.includes(v), v)
  assert.ok(!/\{\w+\}/.test(text))
})

test("sin cliente queda «¡Hola!» y sin {enlace} el enlace se agrega al final", () => {
  assert.ok(fillTicketMessage("¡Hola {cliente}! Gracias.", { ...values, cliente: "" }).startsWith("¡Hola! Gracias."))
  assert.ok(fillTicketMessage("Gracias por tu compra", values).endsWith(values.enlace))
})

test("número de WhatsApp: 10 dígitos lleva lada 52; los cortos no son válidos", () => {
  assert.equal(whatsappNumber("871 123 4567"), "528711234567")
  assert.equal(whatsappNumber("+52 871 123 4567"), "528711234567")
  assert.equal(whatsappNumber("12345"), "")
  assert.ok(whatsappSendUrl("8711234567", "Hola & adiós").startsWith("https://wa.me/528711234567?text=Hola%20%26%20adi%C3%B3s"))
})
