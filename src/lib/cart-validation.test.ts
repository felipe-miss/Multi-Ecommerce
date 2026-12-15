import assert from "node:assert/strict"
import test from "node:test"
import { applyCartVerdicts, describeCartSync, validateCartLines, type CartProductRecord } from "./cart-validation"

const store = { name: "ISLA PAPEL", isActive: true, deletedAt: null }
const foamy: CartProductRecord = { id: "p1", storeId: "s1", name: "FOAMY", price: 12, stock: 3, manageStock: true, variantOptions: [{ name: "Color", values: [{ value: "Verde", quantity: 2 }] }], store }
const verde = [{ name: "Color", value: "Verde" }]
const line = (overrides = {}) => ({ id: "p1:Color:Verde", productId: "p1", storeId: "s1", quantity: 1, variantSelection: verde, ...overrides })

test("producto borrado, de otra tienda o con tienda inactiva queda no disponible", () => {
  assert.equal(validateCartLines([line({ productId: "nope" })], [foamy])[0].status, "unavailable")
  assert.equal(validateCartLines([line({ storeId: "otra" })], [foamy])[0].status, "unavailable")
  assert.equal(validateCartLines([line()], [{ ...foamy, store: { ...store, isActive: false } }])[0].status, "unavailable")
  assert.equal(validateCartLines([line({ variantSelection: [{ name: "Color", value: "Rojo" }] })], [foamy])[0].status, "unavailable")
})

test("el máximo respeta la variante y el stock total", () => {
  const [verdict] = validateCartLines([line()], [foamy])
  assert.deepEqual(verdict, { id: "p1:Color:Verde", status: "ok", name: "FOAMY", price: 12, storeName: "ISLA PAPEL", maxQuantity: 2 })
})

test("aplicar el veredicto quita, recorta, reprecia y explica los cambios", () => {
  const items: { id: string; name: string; price: number; quantity: number; storeName: string; maxQuantity?: number }[] = [
    { id: "a", name: "Viejo", price: 25, quantity: 3, storeName: "X" },
    { id: "b", name: "FOAMY", price: 10, quantity: 5, storeName: "ISLA PAPEL" },
    { id: "c", name: "Agotado", price: 5, quantity: 1, storeName: "ISLA PAPEL" },
    { id: "d", name: "Sin respuesta", price: 1, quantity: 1, storeName: "Y" },
  ]
  const { items: next, summary } = applyCartVerdicts(items, [
    { id: "a", status: "unavailable" },
    { id: "b", status: "ok", name: "FOAMY", price: 12, storeName: "ISLA PAPEL", maxQuantity: 2 },
    { id: "c", status: "ok", name: "Agotado", price: 5, storeName: "ISLA PAPEL", maxQuantity: 0 },
  ])
  assert.deepEqual(next.map((item) => [item.id, item.quantity, item.price]), [["b", 2, 12], ["d", 1, 1]])
  assert.equal(next[0].maxQuantity, 2)
  assert.deepEqual(summary, { removed: ["Viejo"], soldOut: ["Agotado"], reduced: ["FOAMY"], repriced: ["FOAMY"] })
  assert.match(describeCartSync(summary), /ya no está disponible: Viejo/)
})

test("un carrito al día no genera aviso", () => {
  const { summary } = applyCartVerdicts([{ id: "b", name: "FOAMY", price: 12, quantity: 1, storeName: "ISLA PAPEL" }], [{ id: "b", status: "ok", name: "FOAMY", price: 12, storeName: "ISLA PAPEL", maxQuantity: 2 }])
  assert.equal(describeCartSync(summary), "")
})
