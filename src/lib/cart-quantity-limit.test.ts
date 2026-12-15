import assert from "node:assert/strict"
import test from "node:test"

test("conserva artículos legacy y descarta solo el límite persistido inválido", async () => {
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, "window")
  const data = new Map<string, string>()
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: { localStorage: {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => data.set(key, value),
      removeItem: (key: string) => data.delete(key),
    } },
  })

  try {
    const { useCartStore } = await import("../stores/cart")
    data.set("cart-store", JSON.stringify({ version: 2, state: { items: [
      { id: "legacy", productId: "legacy", storeId: "store", name: "Legacy", price: 10, image: "", quantity: 1, storeName: "Tienda", variantKey: "default", variantSelection: [] },
      { id: "invalid", productId: "invalid", storeId: "store", name: "Inválido", price: 10, image: "", quantity: 1, storeName: "Tienda", variantKey: "default", variantSelection: [], maxQuantity: "2" },
    ] } }))
    await useCartStore.persist.rehydrate()
    assert.deepEqual(useCartStore.getState().items.map((item) => [item.id, item.maxQuantity]), [["legacy", undefined], ["invalid", undefined]])
  } finally {
    if (previousWindow) Object.defineProperty(globalThis, "window", previousWindow)
    else Reflect.deleteProperty(globalThis, "window")
  }
})
