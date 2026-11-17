import assert from "node:assert/strict"
import test from "node:test"
import { adjustVariantQuantities, getVariantQuantityLimit, normalizeVariantOptions } from "./product-variants"

const colors = [{ name: "Color", values: [{ value: "Rojo", quantity: 5 }, { value: "Verde", quantity: 5 }] }]
const rojo = [{ name: "Color", value: "Rojo" }]

test("vender descuenta solo la variante elegida", () => {
  const result = adjustVariantQuantities(colors, rojo, -3)
  assert.ok(result?.changed)
  assert.deepEqual(result.options[0].values.map((value) => value.quantity), [2, 5])
})

test("una variante agotada queda en 0 y ya no admite ventas", () => {
  const soldOut = adjustVariantQuantities(colors, rojo, -5)!.options
  assert.equal(getVariantQuantityLimit(normalizeVariantOptions(soldOut), rojo), 0)
  assert.equal(adjustVariantQuantities(soldOut, rojo, -1), null)
})

test("no se vende más de lo que queda de la variante", () => {
  assert.equal(adjustVariantQuantities(colors, rojo, -6), null)
})

test("liberar o reembolsar devuelve las unidades a la variante", () => {
  const sold = adjustVariantQuantities(colors, rojo, -4)!.options
  assert.deepEqual(adjustVariantQuantities(sold, rojo, 4)!.options[0].values.map((value) => value.quantity), [5, 5])
})

test("variantes sin cantidad propia no cambian", () => {
  const result = adjustVariantQuantities([{ name: "Color", values: [{ value: "Rojo" }] }], rojo, -2)
  assert.equal(result?.changed, false)
})

test("devolver stock de una variante que el vendedor borró no falla", () => {
  const result = adjustVariantQuantities(colors, [{ name: "Color", value: "Azul" }], 2)
  assert.equal(result?.changed, false)
  assert.equal(adjustVariantQuantities(colors, [{ name: "Color", value: "Azul" }], -2), null)
})

test("con varias opciones descuenta cada valor elegido", () => {
  const options = [...colors, { name: "Talla", values: [{ value: "M", quantity: 3 }, { value: "L", quantity: 3 }] }]
  const result = adjustVariantQuantities(options, [...rojo, { name: "Talla", value: "M" }], -2)!
  assert.deepEqual(result.options.map((option) => option.values.map((value) => value.quantity)), [[3, 5], [1, 3]])
})
