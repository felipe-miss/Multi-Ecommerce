import assert from "node:assert/strict"
import test from "node:test"
import { filterStoreDirectory, getStoreDirectoryPage, matchesStoreDirectoryFilters, parseStoreDirectoryFilters, sortStoreDirectory, type StoreDirectoryItem } from "./store-directory"

const stores: StoreDirectoryItem[] = [
  { id: "1", name: "Café Azul", slug: "cafe-azul", logoUrl: null, bannerUrl: null, primaryColor: null, description: "Productos locales", isVerified: false, createdAt: "2026-01-01", city: { id: "mx", name: "Ciudad de México", state: "CDMX" }, _count: { products: 2 } },
  { id: "2", name: "Tienda Norte", slug: "tienda-norte", logoUrl: null, bannerUrl: null, primaryColor: null, description: "Moda y hogar", isVerified: true, createdAt: "2025-01-01", city: { id: "mt", name: "Monterrey", state: "Nuevo León" }, _count: { products: 0 } },
  { id: "3", name: "Mercado Verde", slug: "mercado-verde", logoUrl: null, bannerUrl: null, primaryColor: null, description: null, isVerified: false, createdAt: "2026-02-01", city: null, _count: { products: 1 } },
]

test("normaliza filtros y encuentra tiendas sin acentos", () => {
  const filters = parseStoreDirectoryFilters("  CAFÉ  ", "mx")
  assert.deepEqual(filters, { query: "CAFÉ", cityId: "mx" })
  assert.equal(matchesStoreDirectoryFilters(stores[0], filters), true)
  assert.equal(matchesStoreDirectoryFilters(stores[1], filters), false)
})

test("filtra por nombre, descripción y ciudad", () => {
  assert.deepEqual(filterStoreDirectory(stores, parseStoreDirectoryFilters("hogar", undefined)).map((store) => store.id), ["2"])
  assert.deepEqual(filterStoreDirectory(stores, parseStoreDirectoryFilters(undefined, "mx")).map((store) => store.id), ["1"])
})

test("ordena verificadas, después con productos y luego recientes", () => {
  assert.deepEqual(sortStoreDirectory(stores).map((store) => store.id), ["2", "3", "1"])
})

test("obtiene una página de 24 elementos", () => {
  assert.deepEqual(getStoreDirectoryPage([1, 2, 3], 2, 2), [3])
})
