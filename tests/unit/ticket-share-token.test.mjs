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
