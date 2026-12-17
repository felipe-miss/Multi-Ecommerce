import assert from "node:assert/strict"
import test from "node:test"
import { buildPackingList } from "./seller-order-detail"

test("buildPackingList uses snapshots and combines identical lines", () => {
  assert.deepEqual(buildPackingList([
    { productName: "Taza", quantity: 1, productSnapshot: { name: "Taza esmaltada", selectedOptions: [{ name: "Color", value: "Azul" }] } },
    { productName: "Taza", quantity: 2, productSnapshot: { name: "Taza esmaltada", selectedOptions: [{ name: "Color", value: "Azul" }] } },
    { productName: "Taza", quantity: 1, productSnapshot: { name: "Taza esmaltada", selectedOptions: [{ name: "Color", value: "Rojo" }] } },
  ]), [
    { name: "Taza esmaltada", variant: "Color: Azul", quantity: 3 },
    { name: "Taza esmaltada", variant: "Color: Rojo", quantity: 1 },
  ])
})

test("buildPackingList falls back to the order product name", () => {
  assert.deepEqual(buildPackingList([
    { productName: "Pan artesanal", quantity: 2, productSnapshot: null },
  ]), [{ name: "Pan artesanal", variant: null, quantity: 2 }])
})
