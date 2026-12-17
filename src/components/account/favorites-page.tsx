"use client"

import { useEffect, useMemo, useState, useSyncExternalStore } from "react"
import Link from "next/link"
import Image from "next/image"
import { Heart, Trash2, Search } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { formatPrice } from "@/lib/utils"
import { getDiscountPercent } from "@/lib/discount"
import { removeFavorite, readFavoritesFromStorage, subscribeToFavorites, type FavoriteProduct } from "@/lib/favorites"
import { DEFAULT_PRODUCT_IMAGE } from "@/lib/placeholders"
import { plural } from "@/lib/plural"
import { mergeFavorites, type LiveFavoriteProduct, type RefreshedFavorite } from "@/lib/favorites-refresh"

const EMPTY_FAVORITES: readonly FavoriteProduct[] = []

export function FavoritesPage() {
  const favorites = useSyncExternalStore(subscribeToFavorites, readFavoritesFromStorage, () => EMPTY_FAVORITES)
  const [refreshedFavorites, setRefreshedFavorites] = useState<RefreshedFavorite[] | null>(null)
  const [refreshedIds, setRefreshedIds] = useState<string | null>(null)
  const [failedIds, setFailedIds] = useState<string | null>(null)
  const favoriteIds = useMemo(() => favorites.map((favorite) => favorite.id).join(","), [favorites])

  useEffect(() => {
    if (!favoriteIds) {
      return
    }

    let cancelled = false
    fetch(`/api/products/lookup?ids=${encodeURIComponent(favoriteIds)}`)
      .then((response) => {
        if (!response.ok) throw new Error("No se pudieron actualizar los favoritos")
        return response.json() as Promise<{ products: LiveFavoriteProduct[] }>
      })
      .then(({ products }) => {
        if (!cancelled) {
          setRefreshedFavorites(mergeFavorites(favorites, products))
          setRefreshedIds(favoriteIds)
        }
      })
      .catch(() => {
        if (!cancelled) setFailedIds(favoriteIds)
      })

    return () => {
      cancelled = true
    }
  }, [favoriteIds, favorites])

  const visibleFavorites = refreshedIds === favoriteIds && refreshedFavorites
    ? refreshedFavorites
    : favorites.map((favorite) => ({ ...favorite, availability: "available" as const, priceDrop: null }))
  const refreshFailed = failedIds === favoriteIds

  function handleRemove(productId: string) {
    removeFavorite(productId)
  }

  return (
    <div className="container mx-auto px-4 py-8 max-w-5xl">
      <div className="flex items-end justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold">Mis Favoritos</h1>
          <p className="text-sm text-muted-foreground">Productos guardados con el corazón.</p>
        </div>
        <Badge variant="secondary" className="rounded-full px-3 py-1">
          {plural(favorites.length, "guardado", "guardados")}
        </Badge>
      </div>

      {refreshFailed ? <p className="mb-4 text-sm text-muted-foreground" role="status">No pudimos actualizar precios.</p> : null}

      {favorites.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border/60 bg-muted/20 px-6 py-16 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-primary/10 text-primary">
            <Heart className="h-6 w-6" />
          </div>
          <p className="text-lg font-semibold">Aún no guardas productos</p>
          <p className="mt-2 text-sm text-muted-foreground">Toca el corazón en cualquier producto para verlo aquí.</p>
          <Button asChild className="mt-6 rounded-full">
            <Link href="/search">
              <Search className="h-4 w-4" />
              Explorar productos
            </Link>
          </Button>
        </div>
      ) : (
        <div className="grid gap-4 grid-cols-1 md:grid-cols-2 lg:grid-cols-3">
          {visibleFavorites.map((product) => {
            const discount = getDiscountPercent(product.price, product.comparePrice)
            const unavailable = product.availability === "unavailable"
            const canLink = Boolean(product.storeSlug) && !unavailable
            const productHref = product.storeSlug ? `/${product.storeSlug}/${product.slug}` : null
            const productContent = (
              <div className="relative aspect-[4/3] bg-muted">
                <Image src={product.image || DEFAULT_PRODUCT_IMAGE} alt={product.name} fill className="object-cover" />
              </div>
            )
            return (
            <div key={product.id} className="overflow-hidden rounded-2xl border border-border/60 bg-card">
              {canLink && productHref ? <Link href={productHref} className="block">{productContent}</Link> : productContent}
              <div className="space-y-3 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs text-muted-foreground truncate">{product.storeName}</p>
                    {!canLink || !productHref ? <h2 className="font-semibold leading-snug line-clamp-2">{product.name}</h2> : <Link href={productHref} className="block">
                      <h2 className="font-semibold leading-snug line-clamp-2">{product.name}</h2>
                    </Link>}
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="shrink-0 rounded-full text-destructive hover:text-destructive"
                    onClick={() => handleRemove(product.id)}
                    aria-label={`Quitar ${product.name} de favoritos`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>

                <div className="flex items-center gap-2">
                  <p className="text-lg font-bold">{formatPrice(product.price)}</p>
                  {discount !== null && product.comparePrice !== null ? (
                    <p className="text-sm text-muted-foreground line-through">{formatPrice(product.comparePrice)}</p>
                  ) : null}
                </div>

                {product.availability === "out" ? <Badge variant="destructive">Agotado</Badge> : null}
                {unavailable ? <Badge variant="secondary">Ya no disponible</Badge> : null}
                {product.priceDrop !== null ? <Badge variant="success">Bajó {formatPrice(product.priceDrop)}</Badge> : null}

                {canLink && productHref ? <div className="flex gap-2">
                  <Button asChild className="rounded-full">
                    <Link href={productHref}>
                      Ver producto
                    </Link>
                  </Button>
                </div> : null}
              </div>
            </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
