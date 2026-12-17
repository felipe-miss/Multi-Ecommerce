import { plural } from "@/lib/plural"
import Link from "next/link"
import Image from "next/image"
import { ChevronLeft, ChevronRight, MapPin, Package, Store, Sparkles } from "lucide-react"
import { ArrowRight as MorphArrowRight } from "lucide"
import { MorphLink } from "@/components/ui/morph-link"
import { db } from "@/lib/db"
import { Badge } from "@/components/ui/badge"
import { DEFAULT_SHOP_BANNER, DEFAULT_SHOP_ICON } from "@/lib/placeholders"
import { buildKeywords } from "@/lib/seo"
import { breadcrumbJsonLd, jsonLdScript } from "@/lib/seo-jsonld"
import { absoluteUrl } from "@/lib/site-url"
import { VerifiedBadge } from "@/components/public/verified-badge"
import { clampPage, firstParam, getPageWindow, parsePageParam } from "@/lib/pagination"
import { filterStoreDirectory, getStoreDirectoryPage, parseStoreDirectoryFilters, sortStoreDirectory, STORE_DIRECTORY_MAX_RESULTS, STORE_DIRECTORY_PAGE_SIZE, type StoreDirectoryItem } from "@/lib/store-directory"
import type { Metadata } from "next"

export const metadata: Metadata = {
  title: "Tiendas",
  description: "Directorio de tiendas locales activas en AionSite Shop.",
  keywords: buildKeywords("Tiendas", ["tiendas locales", "tiendas activas", "directorio de vendedores"]),
  alternates: { canonical: "/stores" },
  openGraph: { title: "Tiendas | AionSite Shop", description: "Directorio de tiendas locales activas en AionSite Shop.", url: "/stores", siteName: "AionSite Shop", type: "website", images: [absoluteUrl(DEFAULT_SHOP_BANNER)] },
  twitter: { card: "summary_large_image", title: "Tiendas | AionSite Shop", description: "Directorio de tiendas locales activas en AionSite Shop.", images: [absoluteUrl(DEFAULT_SHOP_BANNER)] },
}

type SearchParams = { q?: string | string[]; city?: string | string[]; page?: string | string[] }

const storeSelect = {
  id: true, name: true, slug: true, description: true, logoUrl: true, bannerUrl: true, primaryColor: true, isVerified: true, createdAt: true,
  city: { select: { id: true, name: true, state: true, active: true } },
  _count: { select: { products: { where: { status: "ACTIVE", deletedAt: null } } } },
} as const

async function getStores() {
  return db.store.findMany({ where: { isActive: true, deletedAt: null }, select: storeSelect, orderBy: { createdAt: "desc" }, take: STORE_DIRECTORY_MAX_RESULTS })
}

export default async function StoresPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams
  const filters = parseStoreDirectoryFilters(firstParam(params.q), firstParam(params.city))
  const requestedPage = parsePageParam(params.page)
  const stores = await getStores()
  const filteredStores = sortStoreDirectory(filterStoreDirectory(stores as StoreDirectoryItem[], filters))
  const pages = Math.max(1, Math.ceil(filteredStores.length / STORE_DIRECTORY_PAGE_SIZE))
  const currentPage = clampPage(requestedPage, pages)
  const visibleStores = getStoreDirectoryPage(filteredStores, currentPage)
  const cities = [...new Map(stores.filter((store) => store.city?.active).map((store) => [store.city!.id, { id: store.city!.id, name: store.city!.name, state: store.city!.state }])).values()].sort((a, b) => a.name.localeCompare(b.name, "es"))
  const hasFilters = Boolean(filters.query || filters.cityId)
  const makePageHref = (page: number) => {
    const query = new URLSearchParams()
    if (filters.query) query.set("q", filters.query)
    if (filters.cityId) query.set("city", filters.cityId)
    if (page > 1) query.set("page", String(page))
    return `/stores${query.size ? `?${query}` : ""}`
  }
  const breadcrumbs = breadcrumbJsonLd([{ name: "Inicio", url: "https://shop.aionsite.com.mx" }, { name: "Tiendas", url: "https://shop.aionsite.com.mx/stores" }])

  return (
    <div className="min-h-screen">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(breadcrumbs) }} />
      <div className="bg-card border-b border-border/50"><div className="container mx-auto px-4 py-12 md:py-16"><div className="max-w-2xl">
        <Badge variant="secondary" className="mb-4 bg-primary/10 text-primary border-0"><Store className="w-3 h-3 mr-1" />Directorio</Badge>
        <h1 className="text-3xl md:text-4xl font-bold mb-3 text-balance">Descubre tiendas locales</h1>
        <p className="text-muted-foreground text-lg">{hasFilters ? `${plural(filteredStores.length, "tienda encontrada", "tiendas encontradas")}.` : `${plural(filteredStores.length, "tienda", "tiendas")} para servirte. Apoya emprendedores de tu comunidad.`}</p>
      </div></div></div>

      <div className="container mx-auto px-4 py-8">
        <form method="get" className="mb-8 flex flex-col gap-3 rounded-2xl border border-border/50 bg-card p-4 sm:flex-row sm:items-end">
          <div className="min-w-0 flex-1"><label htmlFor="store-search" className="mb-2 block text-sm font-medium">Buscar tiendas</label><input id="store-search" name="q" defaultValue={filters.query} placeholder="Nombre o descripción" className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" /></div>
          <div className="min-w-0 flex-1"><label htmlFor="store-city" className="mb-2 block text-sm font-medium">Ciudad</label><select id="store-city" name="city" defaultValue={filters.cityId ?? ""} className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"><option value="">Todas las ciudades</option>{cities.map((city) => <option key={city.id} value={city.id}>{city.name}, {city.state}</option>)}</select></div>
          <button type="submit" className="inline-flex h-11 shrink-0 items-center justify-center rounded-md bg-primary px-5 text-sm font-medium text-primary-foreground hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Buscar</button>
          {hasFilters && <Link href="/stores" className="inline-flex h-11 shrink-0 items-center justify-center rounded-md border border-border px-4 text-sm font-medium hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Quitar filtros</Link>}
        </form>

        {visibleStores.length === 0 ? <div className="flex flex-col items-center justify-center py-24 text-center">
          <div className="h-16 w-16 rounded-2xl bg-muted/50 flex items-center justify-center mb-6"><Store className="h-8 w-8 text-muted-foreground/50" /></div>
          <h2 className="text-lg font-semibold mb-2">{hasFilters ? "No encontramos tiendas con esa búsqueda." : "No hay tiendas disponibles"}</h2>
          {hasFilters ? <Link href="/stores" className="font-medium text-primary underline underline-offset-4">Ver todas las tiendas</Link> : <><p className="text-muted-foreground mb-6">Sé el primero en abrir una tienda</p><MorphLink href="/register?role=seller" className="inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3 font-medium text-primary-foreground transition-colors hover:bg-primary/90" icon={MorphArrowRight} iconClassName="h-4 w-4">Abrir mi tienda</MorphLink></>}
        </div> : <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:gap-6 lg:grid-cols-3 xl:grid-cols-4">
            {visibleStores.map((store, index) => <Link key={store.id} href={`/${store.slug}`} className="group overflow-hidden rounded-2xl border border-border/50 bg-card transition-all duration-300 hover:border-primary/20 hover:shadow-xl hover:shadow-primary/5">
              <div className="relative h-32 overflow-hidden bg-muted/50 md:h-36"><Image src={store.bannerUrl || DEFAULT_SHOP_BANNER} alt={store.bannerUrl ? "" : `Banner genérico de ${store.name}`} fill className="object-cover transition-transform duration-500 group-hover:scale-105" /><div className="absolute right-3 top-3 z-30 flex flex-col items-end gap-2">{!hasFilters && currentPage === 1 && index < 3 && <Badge className="rounded-full bg-primary/90 px-2.5 py-1 text-xs text-primary-foreground hover:bg-primary"><Sparkles className="mr-1 h-3 w-3" />Destacada</Badge>}{store.isVerified && <VerifiedBadge compact className="rounded-full bg-background/95 px-2.5 py-1 text-xs text-primary shadow-sm" />}</div></div>
              <div className="p-5"><div className="-mt-12 mb-4 flex items-start gap-4"><div className="z-20 flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl border-[3px] border-card bg-card text-xl font-bold shadow-lg" style={{ color: store.primaryColor ?? undefined }}><Image src={store.logoUrl || DEFAULT_SHOP_ICON} alt={store.logoUrl ? store.name : `Icono genérico de ${store.name}`} width={64} height={64} className="h-full w-full object-cover" /></div></div><h2 className="mb-2 truncate text-base font-semibold transition-colors group-hover:text-primary">{store.name}</h2><div className="mb-2 flex items-center gap-1.5 text-sm text-muted-foreground"><Package className="h-3.5 w-3.5" />{plural(store._count.products, "producto")}</div>{store.city && <div className="mb-3 flex items-center gap-1.5 text-sm text-muted-foreground"><MapPin className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{store.city.name}, {store.city.state}</span></div>}{store.description && <p className="line-clamp-2 text-sm text-muted-foreground">{store.description}</p>}</div>
            </Link>)}
          </div>
          {pages > 1 && <nav aria-label="Paginación de tiendas" className="mt-12 flex flex-wrap items-center justify-center gap-2 pb-8">{currentPage > 1 && <Link href={makePageHref(currentPage - 1)} aria-label="Página anterior" className="flex h-11 w-11 items-center justify-center rounded-full border border-border/50 hover:bg-accent"><ChevronLeft className="h-4 w-4" /></Link>}{getPageWindow(currentPage, pages).map((item, index) => item === "ellipsis" ? <span key={`ellipsis-${index}`} aria-hidden="true" className="flex h-11 w-11 items-center justify-center">…</span> : <Link key={item} href={makePageHref(item)} aria-current={item === currentPage ? "page" : undefined} aria-label={`Página ${item}`} className={`flex h-11 w-11 items-center justify-center rounded-full text-sm font-medium ${item === currentPage ? "bg-primary text-primary-foreground" : "border border-border/50 hover:bg-accent"}`}>{item}</Link>)}{currentPage < pages && <Link href={makePageHref(currentPage + 1)} aria-label="Página siguiente" className="flex h-11 w-11 items-center justify-center rounded-full border border-border/50 hover:bg-accent"><ChevronRight className="h-4 w-4" /></Link>}</nav>}
        </>}
      </div>
    </div>
  )
}
