import test from "node:test"
import assert from "node:assert/strict"

process.env.NEXTAUTH_SECRET = process.env.NEXTAUTH_SECRET || "unit-test-secret"
const { ticketToken, readTicketToken } = await import("../../src/lib/pos/ticket-share.ts")

test("el enlace del ticket se lee de vuelta y no admite alteraciones", () => {
  const token = ticketToken("sale", "cmabc123", "org1")
  assert.deepEqual(readTicketToken(token), { kind: "sale", id: "cmabc123", organizationId: "org1" })
  assert.deepEqual(readTicketToken(ticketToken("return", "r9", "org2")), { kind: "return", id: "r9", organizationId: "org2" })
  const [payload, signature] = token.split(".")
  const forged = Buffer.from("s.otraventa.org1").toString("base64url")
  assert.equal(readTicketToken(`${forged}.${signature}`), null)
  assert.equal(readTicketToken(`${payload}.${signature.slice(0, -1)}x`), null)
  assert.equal(readTicketToken("basura"), null)
})

const { publicOrigin } = await import("../../src/lib/pos/ticket-share.ts")

test("el enlace del ticket siempre lleva dominio, aunque la URL configurada esté vacía o mal", () => {
  const saved = { app: process.env.NEXT_PUBLIC_APP_URL, auth: process.env.NEXTAUTH_URL }
  try {
    const req = (headers, url = "http://localhost:3000/api/x") => new Request(url, { headers })
    process.env.NEXT_PUBLIC_APP_URL = ""
    process.env.NEXTAUTH_URL = "/"
    assert.equal(publicOrigin(req({ host: "pos.minegocio.com", "x-forwarded-proto": "https" })), "https://pos.minegocio.com")
    assert.equal(publicOrigin(req({ "x-forwarded-host": "app.ejemplo.mx" })), "https://app.ejemplo.mx")
    process.env.NEXT_PUBLIC_APP_URL = "https://multipos.ejemplo.com/"
    assert.equal(publicOrigin(req({ host: "localhost:3000" })), "https://multipos.ejemplo.com")
    process.env.NEXT_PUBLIC_APP_URL = "http://localhost:3000"
    assert.equal(publicOrigin(req({ host: "pos.minegocio.com", "x-forwarded-proto": "https" })), "https://pos.minegocio.com")
  } finally {
    process.env.NEXT_PUBLIC_APP_URL = saved.app
    process.env.NEXTAUTH_URL = saved.auth
    if (saved.app === undefined) delete process.env.NEXT_PUBLIC_APP_URL
    if (saved.auth === undefined) delete process.env.NEXTAUTH_URL
  }
})
