import assert from "node:assert/strict"
import test from "node:test"
import { countByView, filterProducts, getInventoryState } from "./product-inventory"

const products = [
  { name: "Café molido", sku: "CAF-1", status: "ACTIVE", manageStock: true, stock: 0 },
  { name: "Taza Azul", sku: "TAZA-2", status: "ACTIVE", manageStock: true, stock: 2 },
  { name: "Jabón", sku: "JAB-3", status: "DRAFT", manageStock: true, stock: 8 },
  { name: "Servicio", sku: null, status: "PAUSED", manageStock: false, stock: 0 },
]

test("clasifica el inventario administrado y no administrado", () => {
  assert.equal(getInventoryState(products[0]), "out")
  assert.equal(getInventoryState(products[1]), "low")
  assert.equal(getInventoryState(products[2]), "ok")
  assert.equal(getInventoryState(products[3]), "untracked")
})

test("filtra por estado y búsqueda sin acentos ni mayúsculas", () => {
  assert.deepEqual(filterProducts(products, { view: "active", query: "CAFE" }).map((product) => product.name), ["Café molido"])
  assert.deepEqual(filterProducts(products, { view: "all", query: "taza-2" }).map((product) => product.name), ["Taza Azul"])
  assert.deepEqual(filterProducts(products, { view: "draft", query: "" }).map((product) => product.name), ["Jabón", "Servicio"])
})

test("cuenta las vistas de inventario", () => {
  assert.deepEqual(countByView(products), { all: 4, active: 2, draft: 2, low: 1, out: 1 })
})
