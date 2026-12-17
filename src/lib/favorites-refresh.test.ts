import assert from "node:assert/strict"
import test from "node:test"
import { mergeFavorites, type LiveFavoriteProduct } from "./favorites-refresh"
import type { FavoriteProduct } from "./favorites"

const saved: FavoriteProduct = {
  id: "cproduct123456789012345678",
  name: "Producto guardado",
  slug: "producto-guardado",
  storeId: "cstore1234567890123456789",
  storeName: "Tienda guardada",
  storeSlug: "tienda-guardada",
  price: 250,
  comparePrice: 300,
  image: "/saved.jpg",
  updatedAt: "2026-12-17T00:00:00.000Z",
}

function live(overrides: Partial<LiveFavoriteProduct> = {}): LiveFavoriteProduct {
  return {
    id: saved.id,
    name: "Producto actual",
    slug: "producto-actual",
    price: 200,
    comparePrice: 250,
    images: ["/current.jpg"],
    manageStock: true,
    stock: 3,
    store: { slug: "tienda-actual", name: "Tienda actual" },
    ...overrides,
  }
}

test("mergeFavorites actualiza datos, marca disponibilidad y calcula la rebaja", () => {
  assert.deepEqual(mergeFavorites([saved], [live()])[0], {
    ...saved,
    name: "Producto actual",
    slug: "producto-actual",
    price: 200,
    comparePrice: 250,
    image: "/current.jpg",
    storeName: "Tienda actual",
    storeSlug: "tienda-actual",
    availability: "available",
    priceDrop: 50,
  })
})

test("mergeFavorites distingue agotados y productos no disponibles", () => {
  const out = mergeFavorites([saved], [live({ stock: 0 })])[0]
  const unavailable = mergeFavorites([saved], [])[0]

  assert.equal(out.availability, "out")
  assert.equal(unavailable.availability, "unavailable")
  assert.equal(unavailable.price, saved.price)
})

test("mergeFavorites no calcula rebaja cuando el precio sube o se mantiene", () => {
  assert.equal(mergeFavorites([saved], [live({ price: 300 })])[0].priceDrop, null)
  assert.equal(mergeFavorites([saved], [live({ price: 250 })])[0].priceDrop, null)
})
