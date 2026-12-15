export type ProductSearchItem = {
  name: string
  tags: string[]
  category?: { name: string } | null
  store?: { name: string } | null
  price: number
  createdAt: Date | string | number
}

export type ProductSort = "default" | "price-asc" | "price-desc" | "newest"

export function normalizeProductSearchText(value: string) {
  return value.trim().toLocaleLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "")
}

export function getProductSort(value: string | undefined): ProductSort {
  if (value === "price-asc" || value === "price-desc" || value === "newest") return value
  return "default"
}

function matchesQuery(product: ProductSearchItem, words: string[]) {
  if (!words.length) return true
  const searchable = [product.name, ...product.tags, product.category?.name ?? "", product.store?.name ?? ""]
    .map(normalizeProductSearchText)
    .join(" ")
  return words.every((word) => searchable.includes(word))
}

export function searchProducts<T extends ProductSearchItem>(products: T[], query: string | undefined, sortValue?: string) {
  const words = normalizeProductSearchText(query ?? "").split(/\s+/).filter(Boolean)
  const matching = products.filter((product) => matchesQuery(product, words))
  const sort = getProductSort(sortValue)
  return matching
    .map((product, index) => ({ product, index }))
    .sort((a, b) => {
      if (sort === "price-asc" || sort === "price-desc") {
        const difference = sort === "price-asc" ? a.product.price - b.product.price : b.product.price - a.product.price
        return difference || a.index - b.index
      }
      if (sort === "newest") {
        const difference = new Date(b.product.createdAt).getTime() - new Date(a.product.createdAt).getTime()
        return difference || a.index - b.index
      }
      if (!words.length) return a.index - b.index
      const aInName = words.some((word) => normalizeProductSearchText(a.product.name).includes(word))
      const bInName = words.some((word) => normalizeProductSearchText(b.product.name).includes(word))
      return Number(bInName) - Number(aInName) || a.index - b.index
    })
    .map(({ product }) => product)
}
