import { normalizeProductSearchText } from "./product-search"

export const LOW_STOCK_THRESHOLD = 3

export type InventoryView = "all" | "active" | "draft" | "low" | "out"
export type InventoryState = "untracked" | "out" | "low" | "ok"

export type InventoryProduct = {
  name: string
  sku: string | null
  status: string
  manageStock: boolean
  stock: number
}

export function getInventoryState({ manageStock, stock }: Pick<InventoryProduct, "manageStock" | "stock">): InventoryState {
  if (!manageStock) return "untracked"
  if (stock <= 0) return "out"
  if (stock <= LOW_STOCK_THRESHOLD) return "low"
  return "ok"
}

function matchesView(product: InventoryProduct, view: InventoryView) {
  if (view === "all") return true
  if (view === "active") return product.status === "ACTIVE"
  if (view === "draft") return product.status !== "ACTIVE"
  return getInventoryState(product) === view
}

export function filterProducts<T extends InventoryProduct>(products: T[], { view, query }: { view: InventoryView; query: string }) {
  const normalizedQuery = normalizeProductSearchText(query)
  return products.filter((product) => {
    if (!matchesView(product, view)) return false
    if (!normalizedQuery) return true
    const searchable = normalizeProductSearchText(`${product.name} ${product.sku ?? ""}`)
    return searchable.includes(normalizedQuery)
  })
}

export function countByView<T extends InventoryProduct>(products: T[]): Record<InventoryView, number> {
  return {
    all: products.length,
    active: products.filter((product) => matchesView(product, "active")).length,
    draft: products.filter((product) => matchesView(product, "draft")).length,
    low: products.filter((product) => matchesView(product, "low")).length,
    out: products.filter((product) => matchesView(product, "out")).length,
  }
}
