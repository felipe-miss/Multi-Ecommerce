import { formatVariantSelection, type ProductVariantSelection } from "./product-variants"

export type SellerOrderDetailItem = {
  quantity: number
  productName: string
  productSnapshot: unknown
}

export type PackingListItem = {
  name: string
  variant: string | null
  quantity: number
}

function readSnapshot(snapshot: unknown) {
  if (!snapshot || typeof snapshot !== "object") return { name: null, variant: null }

  const candidate = snapshot as { name?: unknown; selectedOptions?: unknown }
  const name = typeof candidate.name === "string" && candidate.name.trim() ? candidate.name.trim() : null
  const selectedOptions = Array.isArray(candidate.selectedOptions)
    ? candidate.selectedOptions.flatMap((entry) => {
        if (!entry || typeof entry !== "object") return []
        const option = entry as { name?: unknown; value?: unknown }
        return typeof option.name === "string" && option.name.trim() && typeof option.value === "string" && option.value.trim()
          ? [{ name: option.name.trim(), value: option.value.trim() }]
          : []
      })
    : []

  return {
    name,
    variant: selectedOptions.length ? formatVariantSelection(selectedOptions as ProductVariantSelection[]) : null,
  }
}

export function buildPackingList(items: SellerOrderDetailItem[]): PackingListItem[] {
  const packed = new Map<string, PackingListItem>()

  for (const item of items) {
    const snapshot = readSnapshot(item.productSnapshot)
    const name = snapshot.name ?? item.productName
    const key = `${name}\u0000${snapshot.variant ?? ""}`
    const existing = packed.get(key)
    if (existing) {
      existing.quantity += item.quantity
    } else {
      packed.set(key, { name, variant: snapshot.variant, quantity: item.quantity })
    }
  }

  return [...packed.values()]
}
