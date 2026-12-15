import assert from "node:assert/strict"
import test from "node:test"
import { normalizeProductSearchText, searchProducts } from "./product-search"

const products = [
  { name: "Lápiz azul", tags: ["papelería"], category: { name: "Escolar" }, store: { name: "Tienda Ñandú" }, price: 20, createdAt: "2025-01-01" },
  { name: "Cuaderno", tags: ["lápiz", "azul"], category: { name: "Papelería" }, store: { name: "La Casa" }, price: 30, createdAt: "2025-03-01" },
  { name: "Taza", tags: ["regalo"], category: { name: "Hogar" }, store: { name: "Ñandú" }, price: 10, createdAt: "2025-02-01" },
]

test("normaliza acentos y ñ", () => assert.equal(normalizeProductSearchText("  LÁPIZ Ñ  "), "lapiz n"))
test("busca varias palabras en campos permitidos", () => assert.deepEqual(searchProducts(products, "lapiz azul").map((product) => product.name), ["Lápiz azul", "Cuaderno"]))
test("busca por tienda", () => assert.deepEqual(searchProducts(products, "nandu").map((product) => product.name), ["Lápiz azul", "Taza"]))
test("prioriza coincidencias en el nombre", () => assert.deepEqual(searchProducts(products, "azul").map((product) => product.name), ["Lápiz azul", "Cuaderno"]))
test("query vacío conserva el orden", () => assert.deepEqual(searchProducts(products, "   ").map((product) => product.name), ["Lápiz azul", "Cuaderno", "Taza"]))
test("ordena por precio y fecha de forma estable", () => {
  assert.deepEqual(searchProducts(products, "", "price-asc").map((product) => product.name), ["Taza", "Lápiz azul", "Cuaderno"])
  assert.deepEqual(searchProducts(products, "", "price-desc").map((product) => product.name), ["Cuaderno", "Lápiz azul", "Taza"])
  assert.deepEqual(searchProducts(products, "", "newest").map((product) => product.name), ["Cuaderno", "Taza", "Lápiz azul"])
})
test("sort desconocido usa el orden predeterminado", () => assert.deepEqual(searchProducts(products, "azul", "other").map((product) => product.name), ["Lápiz azul", "Cuaderno"]))
