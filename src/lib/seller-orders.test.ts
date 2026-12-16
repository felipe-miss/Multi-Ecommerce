import assert from "node:assert/strict"
import test from "node:test"
import { buildSellerWhatsAppUrl, getOrderContact, getSellerNextStep } from "./seller-orders"

test("prefers checkout contact data and validates JSON", () => {
  assert.deepEqual(getOrderContact({
    customer: { name: "Cuenta", email: "cuenta@example.com", phone: "5511111111" },
    customerEmail: "pedido@example.com",
    customerInfo: JSON.stringify({ fullName: "Pedido", email: "pedido@example.com", phone: "5522222222" }),
  }), { name: "Pedido", email: "pedido@example.com", phone: "5522222222" })
  assert.deepEqual(getOrderContact({ customer: { name: "Cuenta" }, customerInfo: "no-json" }), { name: "Cuenta", phone: null, email: null })
})

test("returns seller next steps", () => {
  assert.equal(getSellerNextStep("AWAITING_CONFIRMATION", "TRANSFER"), "Revisa tu banco y confirma la transferencia")
  assert.equal(getSellerNextStep("PENDING_PAYMENT", "CASH_ON_DELIVERY"), "Prepara el pedido; cobras al entregar")
  assert.equal(getSellerNextStep("PAID", "STRIPE"), "Prepara el pedido")
  assert.equal(getSellerNextStep("PROCESSING", "STRIPE", "PICKUP"), "Avisa al comprador que está listo")
  assert.equal(getSellerNextStep("DELIVERED", "STRIPE"), null)
})

test("builds a Mexican WhatsApp URL only for valid phones", () => {
  const url = buildSellerWhatsAppUrl("+52 222 123 4567", "ABC123", "Tienda Uno")
  assert.equal(url, "https://wa.me/522221234567?text=Hola%2C%20te%20escribo%20de%20Tienda%20Uno%20por%20tu%20pedido%20%23ABC123.")
  assert.equal(buildSellerWhatsAppUrl("12345", "ABC123", "Tienda"), null)
})
