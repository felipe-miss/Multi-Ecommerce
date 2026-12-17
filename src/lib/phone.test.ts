import assert from "node:assert/strict"
import test from "node:test"
import { buildWhatsAppUrl, formatMxPhone, normalizeMxPhone } from "./phone"

test("normalizeMxPhone acepta formatos mexicanos comunes", () => {
  assert.equal(normalizeMxPhone("55 1234 5678"), "5512345678")
  assert.equal(normalizeMxPhone("(55) 1234-5678"), "5512345678")
  assert.equal(normalizeMxPhone("+52 55 1234 5678"), "5512345678")
  assert.equal(normalizeMxPhone("+52 1 55 1234 5678"), "5512345678")
})

test("normalizeMxPhone rechaza números incompletos o no mexicanos", () => {
  assert.equal(normalizeMxPhone(""), null)
  assert.equal(normalizeMxPhone(null), null)
  assert.equal(normalizeMxPhone("12345"), null)
  assert.equal(normalizeMxPhone("123456789"), null)
  assert.equal(normalizeMxPhone("0512345678"), null)
  assert.equal(normalizeMxPhone("+1 415 555 1234"), null)
  assert.equal(normalizeMxPhone("52155123456789"), null)
})

test("formatMxPhone muestra el número legible", () => {
  assert.equal(formatMxPhone("+5215512345678"), "55 1234 5678")
  assert.equal(formatMxPhone("9381234567"), "938 123 4567")
  assert.equal(formatMxPhone(" abc "), "abc")
})

test("buildWhatsAppUrl arma el enlace con mensaje opcional", () => {
  assert.equal(buildWhatsAppUrl("55 1234 5678"), "https://wa.me/525512345678")
  assert.equal(buildWhatsAppUrl("5512345678", "Hola ¿abren hoy?"), `https://wa.me/525512345678?text=${encodeURIComponent("Hola ¿abren hoy?")}`)
  assert.equal(buildWhatsAppUrl("123"), null)
})
