"use client"

import { useEffect } from "react"
import { useCartStore } from "@/stores/cart"

// Only rendered for a verified order: removes that store's items and keeps other stores' carts.
export function ClearCartOnSuccess({ storeId }: { storeId: string }) {
  const removeStoreItems = useCartStore((s) => s.removeStoreItems)
  useEffect(() => {
    removeStoreItems(storeId)
  }, [removeStoreItems, storeId])
  return null
}
