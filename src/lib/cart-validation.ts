import { getVariantQuantityLimit, isValidVariantSelection, normalizeVariantOptions, type ProductVariantSelection } from "./product-variants"

export const MAX_CART_LINE_QUANTITY = 99

export type CartLineInput = { id: string; productId: string; storeId: string; quantity: number; variantSelection: ProductVariantSelection[] }
export type CartProductRecord = {
  id: string; storeId: string; name: string; price: number; stock: number; manageStock: boolean; variantOptions: unknown
  store: { name: string; isActive: boolean; deletedAt: Date | null }
}
export type CartLineVerdict =
  | { id: string; status: "unavailable" }
  | { id: string; status: "ok"; name: string; price: number; storeName: string; maxQuantity: number }

// The persisted cart can outlive products, stores, prices and stock; the server has the last word.
export function validateCartLines(lines: CartLineInput[], products: CartProductRecord[]): CartLineVerdict[] {
  return lines.map((line) => {
    const product = products.find((candidate) => candidate.id === line.productId)
    if (!product || product.storeId !== line.storeId || !product.store.isActive || product.store.deletedAt) return { id: line.id, status: "unavailable" }
    const options = normalizeVariantOptions(product.variantOptions)
    if (!isValidVariantSelection(options, line.variantSelection)) return { id: line.id, status: "unavailable" }
    const stockLimit = product.manageStock
      ? Math.min(getVariantQuantityLimit(options, line.variantSelection) ?? product.stock, product.stock)
      : MAX_CART_LINE_QUANTITY
    const maxQuantity = Math.max(0, Math.min(stockLimit, MAX_CART_LINE_QUANTITY))
    return { id: line.id, status: "ok", name: product.name, price: product.price, storeName: product.store.name, maxQuantity }
  })
}

export type CartSyncSummary = { removed: string[]; soldOut: string[]; reduced: string[]; repriced: string[] }

export function applyCartVerdicts<T extends { id: string; name: string; price: number; quantity: number; storeName: string; maxQuantity?: number }>(items: T[], verdicts: CartLineVerdict[]) {
  const byId = new Map(verdicts.map((verdict) => [verdict.id, verdict]))
  const summary: CartSyncSummary = { removed: [], soldOut: [], reduced: [], repriced: [] }
  const next: T[] = []
  for (const item of items) {
    const verdict = byId.get(item.id)
    if (!verdict) { next.push(item); continue }
    if (verdict.status === "unavailable") { summary.removed.push(item.name); continue }
    if (verdict.maxQuantity < 1) { summary.soldOut.push(verdict.name); continue }
    if (item.quantity > verdict.maxQuantity) summary.reduced.push(verdict.name)
    if (Math.round(item.price * 100) !== Math.round(verdict.price * 100)) summary.repriced.push(verdict.name)
    next.push({ ...item, name: verdict.name, price: verdict.price, storeName: verdict.storeName, maxQuantity: verdict.maxQuantity, quantity: Math.min(item.quantity, verdict.maxQuantity) })
  }
  return { items: next, summary }
}

export function describeCartSync(summary: CartSyncSummary) {
  const parts: string[] = []
  const list = (names: string[]) => [...new Set(names)].join(", ")
  if (summary.removed.length) parts.push(`Quitamos del carrito lo que ya no está disponible: ${list(summary.removed)}.`)
  if (summary.soldOut.length) parts.push(`Se agotó: ${list(summary.soldOut)}.`)
  if (summary.reduced.length) parts.push(`Ajustamos la cantidad a las existencias de: ${list(summary.reduced)}.`)
  if (summary.repriced.length) parts.push(`Actualizamos el precio de: ${list(summary.repriced)}.`)
  return parts.join(" ")
}
