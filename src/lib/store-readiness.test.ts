import assert from "node:assert/strict"
import test from "node:test"
import { getStoreReadiness } from "./store-readiness"

const base = {
  slug: "tienda",
  address: "Av. Reforma 1",
  phone: "5555555555",
  openingHours: "Lun a Vie",
  stripeOnboarded: true,
  stripePaymentsEnabled: true,
  cashOnDeliveryEnabled: false,
  transferEnabled: false,
  logoUrl: "logo.jpg",
  description: "Una tienda de prueba",
  products: [{ status: "ACTIVE", images: ["foto.jpg"] }],
}

test("marks a complete store as ready", () => {
  const readiness = getStoreReadiness(base)
  assert.equal(readiness.requiredPending, 0)
  assert.equal(readiness.done, readiness.total)
})

test("requires transfer details even when another payment method works", () => {
  const readiness = getStoreReadiness({
    ...base,
    transferEnabled: true,
    transferAccountName: "Titular",
    transferAccountNumber: "123",
  })
  assert.equal(readiness.requiredPending, 1)
  assert.equal(readiness.items.find((item) => item.id === "transfer-details")?.label, "Completa los datos para transferencia")
})

test("links an existing product to products and counts missing photos", () => {
  const readiness = getStoreReadiness({
    ...base,
    products: [{ status: "DRAFT", images: [] }],
  })
  assert.equal(readiness.items.find((item) => item.id === "active-product")?.href, "/dashboard/tienda/products")
  assert.equal(readiness.items.some((item) => item.id === "product-photos"), false)
})

test("uses singular and plural photo labels", () => {
  const one = getStoreReadiness({ ...base, products: [{ status: "ACTIVE", images: [] }] })
  const many = getStoreReadiness({ ...base, products: [{ status: "ACTIVE", images: [] }, { status: "ACTIVE", images: [] }] })
  assert.equal(one.items.find((item) => item.id === "product-photos")?.label, "1 producto sin foto")
  assert.equal(many.items.find((item) => item.id === "product-photos")?.label, "2 productos sin foto")
})
