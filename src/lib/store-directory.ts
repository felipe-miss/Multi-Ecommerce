import { normalizeProductSearchText } from "./product-search"

export const STORE_DIRECTORY_PAGE_SIZE = 24
/** Límite de seguridad para que el filtrado sin acentos en memoria sea acotado. */
export const STORE_DIRECTORY_MAX_RESULTS = 500

export type StoreDirectoryFilters = { query: string; cityId?: string }

export type StoreDirectoryItem = {
  id: string
  name: string
  slug: string
  description: string | null
  logoUrl: string | null
  bannerUrl: string | null
  primaryColor: string | null
  isVerified: boolean
  createdAt: Date | string | number
  city: { id: string; name: string; state: string } | null
  _count: { products: number }
}

export function parseStoreDirectoryFilters(query: string | undefined, cityId: string | undefined): StoreDirectoryFilters {
  return { query: query?.trim() ?? "", cityId: cityId?.trim() || undefined }
}

export function matchesStoreDirectoryFilters(store: StoreDirectoryItem, filters: StoreDirectoryFilters) {
  if (filters.cityId && store.city?.id !== filters.cityId) return false
  if (!filters.query) return true
  const searchable = normalizeProductSearchText(`${store.name} ${store.description ?? ""}`)
  return normalizeProductSearchText(filters.query).split(/\s+/).filter(Boolean).every((word) => searchable.includes(word))
}

export function filterStoreDirectory(stores: StoreDirectoryItem[], filters: StoreDirectoryFilters) {
  return stores.filter((store) => matchesStoreDirectoryFilters(store, filters))
}

export function sortStoreDirectory(stores: StoreDirectoryItem[]) {
  return stores
    .map((store, index) => ({ store, index }))
    .sort((a, b) => {
      const verifiedDifference = Number(b.store.isVerified) - Number(a.store.isVerified)
      if (verifiedDifference) return verifiedDifference
      const productsDifference = Number(b.store._count.products > 0) - Number(a.store._count.products > 0)
      if (productsDifference) return productsDifference
      const createdDifference = new Date(b.store.createdAt).getTime() - new Date(a.store.createdAt).getTime()
      return createdDifference || a.index - b.index
    })
    .map(({ store }) => store)
}

export function getStoreDirectoryPage<T>(stores: T[], page: number, pageSize = STORE_DIRECTORY_PAGE_SIZE) {
  const start = (Math.max(page, 1) - 1) * pageSize
  return stores.slice(start, start + pageSize)
}
