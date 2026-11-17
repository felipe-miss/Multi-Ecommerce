"use client"

import { useEffect, useRef } from "react"
import { toast } from "sonner"
import { useCartStore } from "@/stores/cart"
import { applyCartVerdicts, describeCartSync, type CartLineVerdict } from "@/lib/cart-validation"

type Item = ReturnType<typeof useCartStore.getState>["items"][number]

const cartSignature = (items: Item[]) => JSON.stringify(items.map((item) => [item.id, item.productId, item.storeId, item.quantity, item.price]))

/**
 * Reconciles the persisted cart with the server (deleted products, inactive stores, new prices,
 * lower stock). Renders nothing; mount it wherever the buyer looks at the cart.
 */
export function CartSync() {
  const items = useCartStore((state) => state.items)
  const lastChecked = useRef<string | null>(null)
  const signature = cartSignature(items)

  useEffect(() => {
    if (!items.length || lastChecked.current === signature) return
    let active = true
    const payload = items.map(({ id, productId, storeId, quantity, variantSelection }) => ({ id, productId, storeId, quantity, variantSelection }))
    fetch("/api/cart/validate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ items: payload }) })
      .then((response) => (response.ok ? response.json() : null))
      .then((data: { items?: CartLineVerdict[] } | null) => {
        if (!active || !data?.items) return
        lastChecked.current = signature
        const { items: next, summary } = applyCartVerdicts(useCartStore.getState().items, data.items)
        const message = describeCartSync(summary)
        if (!message) return
        lastChecked.current = cartSignature(next)
        useCartStore.setState({ items: next })
        toast.info(message, { id: "cart-sync", duration: 8000 })
      })
      // Offline: keep the cart as is; the server quote at checkout still rejects stale data.
      .catch(() => {})
    return () => { active = false }
  }, [items, signature])

  return null
}
