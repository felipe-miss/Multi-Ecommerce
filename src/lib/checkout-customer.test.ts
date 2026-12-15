import assert from "node:assert/strict"
import test from "node:test"
import { buildCheckoutBlockedReason, checkoutCustomerSchema } from "./checkout-customer"

const customer = { fullName: "Cliente de prueba", email: "cliente@example.com", phone: "+52 (938) 123-4567", city: "Carmen" }

test("checkout rejects whitespace-only identity and non-phone text", () => {
  for (const invalid of [{ fullName: "   " }, { city: "  " }, { phone: "abcdefghi" }, { phone: "         " }]) {
    assert.equal(checkoutCustomerSchema.safeParse({ ...customer, ...invalid }).success, false)
  }
})

test("checkout trims identity fields and accepts formatted phone numbers", () => {
  assert.deepEqual(checkoutCustomerSchema.parse({ ...customer, fullName: " Cliente de prueba ", email: " cliente@example.com ", city: " Carmen " }), customer)
})

test("checkout reports only missing or invalid customer fields", () => {
  assert.equal(buildCheckoutBlockedReason({}), "Completa nombre, correo, teléfono y ciudad para continuar.")
  assert.equal(buildCheckoutBlockedReason({ ...customer, phone: "123" }), "Completa teléfono para continuar.")
  assert.equal(buildCheckoutBlockedReason({ ...customer, phone: "123", city: "" }), "Completa teléfono y ciudad para continuar.")
  assert.equal(buildCheckoutBlockedReason(customer), "")
})
