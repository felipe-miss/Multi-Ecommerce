import assert from "node:assert/strict"
import test from "node:test"
import { getBuyerOrderSummary } from "./buyer-order-summary"

test("uses the purchased snapshot and counts products beyond the preview", () => {
  const summary = getBuyerOrderSummary({
    status: "PAID",
    paymentMethod: "STRIPE",
    deliveryMethod: "PICKUP",
    itemCount: 4,
    items: [{ quantity: 2, productName: "Nombre actual", productSnapshot: { name: "Nombre comprado", selectedOptions: [{ name: "Color", value: "Azul" }] } }],
  })

  assert.deepEqual(summary, {
    firstProductName: "Nombre comprado",
    firstProductQuantity: 2,
    firstProductVariant: "Color: Azul",
    additionalProductCount: 3,
    nextStep: "Espera a que la tienda prepare tu pedido para recogerlo.",
  })
})

test("handles malformed snapshots without inventing a variant", () => {
  const summary = getBuyerOrderSummary({
    status: "DELIVERED",
    paymentMethod: "STRIPE",
    itemCount: 1,
    items: [{ quantity: 1, productName: "Producto actual", productSnapshot: { name: 42, selectedOptions: [null, { name: "Talla" }, { name: "Talla", value: "M" }] } }],
  })

  assert.equal(summary.firstProductName, "Producto actual")
  assert.equal(summary.firstProductVariant, "Talla: M")
  assert.equal(summary.nextStep, null)
})

test("shows transfer confirmation only for the matching order state", () => {
  assert.equal(
    getBuyerOrderSummary({ status: "AWAITING_CONFIRMATION", paymentMethod: "TRANSFER", itemCount: 0, items: [] }).nextStep,
    "Espera la confirmación de tu transferencia.",
  )
  assert.equal(
    getBuyerOrderSummary({ status: "AWAITING_CONFIRMATION", paymentMethod: "STRIPE", itemCount: 0, items: [] }).nextStep,
    null,
  )
})

test("counts every product after the first one shown", () => {
  const item = { quantity: 1, productName: "A", productSnapshot: null }
  const base = { status: "PAID", paymentMethod: "STRIPE" }
  assert.equal(getBuyerOrderSummary({ ...base, itemCount: 2, items: [item, item] }).additionalProductCount, 1)
  assert.equal(getBuyerOrderSummary({ ...base, itemCount: 5, items: [item, item, item] }).additionalProductCount, 4)
  assert.equal(getBuyerOrderSummary({ ...base, itemCount: 1, items: [item] }).additionalProductCount, 0)
})

test("does not ask cash on delivery buyers to pay in advance", () => {
  assert.equal(getBuyerOrderSummary({ status: "PENDING_PAYMENT", paymentMethod: "CASH_ON_DELIVERY", itemCount: 0, items: [] }).nextStep, "Pagas al recibir tu pedido.")
})
