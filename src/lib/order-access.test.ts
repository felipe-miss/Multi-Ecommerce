import assert from "node:assert/strict"
import test from "node:test"
import { buildOrderPath, createOrderAccessToken, verifyOrderAccessToken } from "./order-access"

const secret = "secreto-de-prueba"
const orderId = "cmwf3y9hp000c68cn87yqexh7"

test("el enlace firmado abre solo su propio pedido", () => {
  const token = createOrderAccessToken(orderId, secret)
  assert.equal(verifyOrderAccessToken(orderId, token, secret), true)
  assert.equal(verifyOrderAccessToken("cmwf3zi1z000g68cnrpvj6jh2", token, secret), false)
})

test("la referencia corta, un token vacío o alterado no dan acceso", () => {
  const token = createOrderAccessToken(orderId, secret)
  assert.equal(verifyOrderAccessToken(orderId, "87YQEXH7", secret), false)
  assert.equal(verifyOrderAccessToken(orderId, "", secret), false)
  assert.equal(verifyOrderAccessToken(orderId, null, secret), false)
  assert.equal(verifyOrderAccessToken(orderId, (token[0] === "a" ? "b" : "a") + token.slice(1), secret), false)
  assert.equal(verifyOrderAccessToken(orderId, token, "otro-secreto"), false)
})

test("la ruta pública incluye el id completo y el token", () => {
  assert.equal(buildOrderPath(orderId, secret), `/orders/${orderId}?t=${createOrderAccessToken(orderId, secret)}`)
})

test("sin secreto no se generan enlaces", () => {
  assert.throws(() => createOrderAccessToken(orderId, ""))
})
