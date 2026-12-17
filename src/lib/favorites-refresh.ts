import type { FavoriteProduct } from "@/lib/favorites"

export type LiveFavoriteProduct = {
  id: string
  name: string
  slug: string
  price: number
  comparePrice: number | null
  images: string[]
  manageStock: boolean
  stock: number
  store: { slug: string; name: string }
}

export type RefreshedFavorite = FavoriteProduct & {
  availability: "available" | "out" | "unavailable"
  priceDrop: number | null
}

export function mergeFavorites(saved: readonly FavoriteProduct[], live: readonly LiveFavoriteProduct[]): RefreshedFavorite[] {
  const liveById = new Map(live.map((product) => [product.id, product]))

  return saved.map((favorite) => {
    const current = liveById.get(favorite.id)
    if (!current) {
      return { ...favorite, availability: "unavailable", priceDrop: null }
    }

    const priceDrop = current.price < favorite.price ? favorite.price - current.price : null
    return {
      ...favorite,
      name: current.name,
      slug: current.slug,
      price: current.price,
      comparePrice: current.comparePrice,
      image: current.images[0] ?? favorite.image,
      storeName: current.store.name,
      storeSlug: current.store.slug,
      availability: current.manageStock && current.stock <= 0 ? "out" : "available",
      priceDrop,
    }
  })
}
