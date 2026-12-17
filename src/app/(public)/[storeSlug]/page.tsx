import { plural } from "@/lib/plural"
import { StoreContactCard } from "@/components/stores/store-contact-card"
import { notFound } from "next/navigation"
import Image from "next/image"
import Link from "next/link"
import { Package, ChevronLeft, ChevronRight, Store, Truck } from "lucide-react"
import { db } from "@/lib/db"
import { Badge } from "@/components/ui/badge"
import { ProductCard } from "@/components/products/product-card"
import { DEFAULT_SHOP_BANNER, DEFAULT_SHOP_ICON } from "@/lib/placeholders"
import { buildKeywords } from "@/lib/seo"
import { breadcrumbJsonLd, jsonLdScript } from "@/lib/seo-jsonld"
import { VerifiedBadge } from "@/components/public/verified-badge"
import type { Metadata } from "next"
import { PAYMENT_METHOD_LABELS } from "@/lib/payment-methods"
import { isLocalDeliveryConfigured } from "@/lib/delivery"
import { clampPage, firstParam, getPageWindow, parsePageParam } from "@/lib/pagination"
import { ShareStoreButton } from "@/components/public/share-store-button"
import { cache } from "react"

type Params = { storeSlug: string }
type SearchParams = { category?: string | string[]; page?: string | string[] }

const getStore = cache(async (slug: string) => {
  return db.store.findFirst({
    where: { slug, isActive: true, deletedAt: null },
      select: {
        id: true,
        name: true,
        slug: true,
        description: true,
        address: true, phone: true, openingHours: true, deliveryZone: true, deliveryFee: true, latitude: true, longitude: true,
        city: { select: { name: true, state: true } },
        logoUrl: true,
        bannerUrl: true,
        primaryColor: true,
        isVerified: true,
        cashOnDeliveryEnabled: true,
        transferEnabled: true,
        stripeOnboarded: true, stripePaymentsEnabled: true,
        _count: { select: { products: { where: { status: "ACTIVE", deletedAt: null } } } },
      },
  })
})

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<Params>
  searchParams: Promise<SearchParams>
}): Promise<Metadata> {
  const { storeSlug } = await params
  const { category: categoryParam, page: pageParam } = await searchParams
  const category = firstParam(categoryParam)
  const page = firstParam(pageParam)
  const store = await getStore(storeSlug)
  if (!store) return { title: "Tienda no encontrada" }
  const location = store.city ? [store.city.name, store.city.state].filter(Boolean).join(", ") : ""

  const description = store.description
    ?? `${store.name}${location ? ` en ${location}` : ""} en AionSite Shop. Explora sus productos disponibles.`
  const hasFilters = Boolean(category || (page && page !== "1"))

    return {
      title: store.name,
      description,
      keywords: buildKeywords(store.name, ["tienda local", "vendedores locales"]),
      alternates: { canonical: `/${store.slug}` },
      robots: hasFilters ? { index: false, follow: true } : { index: true, follow: true },
      openGraph: {
        title: store.name,
      description,
      url: `/${store.slug}`,
      type: "website",
      images: [store.bannerUrl || DEFAULT_SHOP_BANNER],
    },
  }
}

async function getStoreProducts(storeId: string, categorySlug?: string, page = 1) {
  const take = 24
  const where = {
    storeId,
    status: "ACTIVE" as const,
    deletedAt: null,
    store: { isActive: true, deletedAt: null },
    ...(categorySlug ? { category: { slug: categorySlug } } : {}),
  }
  const total = await db.product.count({ where })
  const pages = Math.max(1, Math.ceil(total / take))
  const currentPage = clampPage(page, pages)
  const products = await db.product.findMany({
      where,
      include: { store: { select: { name: true, slug: true, primaryColor: true } }, category: true },
      orderBy: { createdAt: "desc" },
      take,
      skip: (currentPage - 1) * take,
    })
  return { products, total, pages, currentPage }
}

async function getStoreCategories(storeId: string) {
  const products = await db.product.findMany({
    where: { storeId, status: "ACTIVE", deletedAt: null },
    select: { category: { select: { id: true, name: true, slug: true } } },
    distinct: ["categoryId"],
  })
  return products.map((p) => p.category)
}

export default async function StorePage({
  params,
  searchParams,
}: {
  params: Promise<Params>
  searchParams: Promise<SearchParams>
}) {
  const { storeSlug } = await params
  const { category: categoryParam, page: pageParam } = await searchParams
  const category = firstParam(categoryParam)
  const page = parsePageParam(pageParam)

  const store = await getStore(storeSlug)
  if (!store) notFound()

  const [{ products, total, pages, currentPage }, categories] = await Promise.all([
    getStoreProducts(store.id, category, page),
    getStoreCategories(store.id),
  ])

  const breadcrumbs = breadcrumbJsonLd([
    { name: "Inicio", url: "https://shop.aionsite.com.mx" },
    { name: store.name, url: `https://shop.aionsite.com.mx/${store.slug}` },
  ])

  return (
    <div className="min-h-screen">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(breadcrumbs) }} />
      {/* Hero Banner */}
      <div className="relative h-48 md:h-64 lg:h-80 bg-muted overflow-hidden">
        <Image
          src={store.bannerUrl || DEFAULT_SHOP_BANNER}
          alt={store.bannerUrl ? "" : `Banner genérico de ${store.name}`}
          fill
          className="object-contain"
          priority
        />
        {/* Overlay */}
        <div className="absolute inset-0 bg-gradient-to-t from-background/80 via-transparent to-transparent" />
      </div>

      {/* Store Header */}
      <div className="container mx-auto px-4">
        <div className="relative mt-6 mb-8">
          <div className="bg-card rounded-2xl border border-border/50 p-6 md:p-8 shadow-xl shadow-primary/5">
            <div className="flex flex-col md:flex-row md:items-end gap-6">
              {/* Logo */}
              <div
                className="h-24 w-24 md:h-28 md:w-28 rounded-2xl border-4 border-card bg-card flex items-center justify-center text-3xl font-bold shrink-0 overflow-hidden shadow-lg -mt-16 md:-mt-20"
                style={{ color: store.primaryColor ?? undefined }}
              >
                <Image
                  src={store.logoUrl || DEFAULT_SHOP_ICON}
                  alt={store.logoUrl ? store.name : `Icono genérico de ${store.name}`}
                  width={112}
                  height={112}
                  className="h-full w-full object-cover"
                />
              </div>
              
              {/* Info */}
              <div className="flex-1 min-w-0">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap mb-2">
                      <h1 className="text-2xl md:text-3xl font-bold">{store.name}</h1>
                      {store.isVerified && <VerifiedBadge compact />}
                      {store.stripeOnboarded && store.stripePaymentsEnabled && (
                        <Badge variant="outline" className="border-primary/30 text-primary">
                          {PAYMENT_METHOD_LABELS.STRIPE}
                        </Badge>
                      )}
                      {store.cashOnDeliveryEnabled && (
                        <Badge variant="outline" className="border-primary/30 text-primary">
                          {PAYMENT_METHOD_LABELS.CASH_ON_DELIVERY}
                        </Badge>
                      )}
                      {store.transferEnabled && (
                        <Badge variant="outline" className="border-primary/30 text-primary">
                          {PAYMENT_METHOD_LABELS.TRANSFER}
                        </Badge>
                      )}
                    </div>
                    <div className="flex items-center gap-4 text-sm text-muted-foreground flex-wrap">
                      <span className="flex items-center gap-1.5">
                        <Package className="h-4 w-4" />
                        {plural(store._count.products, "producto")}
                      </span>
                      <span className="flex items-center gap-1.5">
                        <Store className="h-4 w-4" />
                        Recoge en tienda
                      </span>
                      {isLocalDeliveryConfigured(store) && (
                        <span className="flex items-center gap-1.5">
                          <Truck className="h-4 w-4" />
                          Entrega a domicilio
                        </span>
                      )}
                    </div>
                  </div>
                  
                  {/* Actions */}
                  <div className="flex items-center gap-2">
                    <a href="#contacto" className="inline-flex min-h-11 items-center rounded-md border px-3 text-sm font-medium hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Contacto</a>
                    <ShareStoreButton />
                  </div>
                </div>
                
                {store.description && (
                  <p className="text-muted-foreground mt-4 max-w-2xl">{store.description}</p>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Category filter */}
        {categories.length > 1 && (
          <div className="mb-8">
            <p className="text-sm font-medium text-muted-foreground mb-3">Categorías</p>
            <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-none">
              <Link
                href={`/${storeSlug}`}
                className={`shrink-0 px-5 py-2 rounded-full text-sm font-medium border transition-all duration-200 ${
                  !category
                    ? "bg-primary text-primary-foreground border-primary shadow-md shadow-primary/20"
                    : "bg-card hover:bg-accent border-border/50 hover:border-primary/30"
                }`}
              >
                Todos
              </Link>
              {categories.map((cat) => (
                <Link
                  key={cat.id}
                  href={`/${storeSlug}?category=${cat.slug}`}
                  className={`shrink-0 px-5 py-2 rounded-full text-sm font-medium border transition-all duration-200 ${
                    category === cat.slug
                      ? "bg-primary text-primary-foreground border-primary shadow-md shadow-primary/20"
                      : "bg-card hover:bg-accent border-border/50 hover:border-primary/30"
                  }`}
                >
                  {cat.name}
                </Link>
              ))}
            </div>
          </div>
        )}

        {/* Products */}
        {products.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-24 text-center">
            <div className="h-16 w-16 rounded-2xl bg-muted/50 flex items-center justify-center mb-6">
              <Package className="h-8 w-8 text-muted-foreground/50" />
            </div>
            <h3 className="text-lg font-semibold mb-2">
              {category ? "No hay productos en esta categoría" : "Esta tienda aún no tiene productos"}
            </h3>
            <p className="text-muted-foreground">
              Vuelve pronto para ver las novedades
            </p>
          </div>
        ) : (
          <>
            <div className="mb-6 flex items-center justify-between">
              <p className="text-sm text-muted-foreground">
                Mostrando <span className="font-medium text-foreground">{products.length}</span> de{" "}
                <span className="font-medium text-foreground">{total}</span>{" "}
                {total === 1 ? "producto" : "productos"}
              </p>
            </div>
            
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4 md:gap-6">
              {products.map((product) => (
                <ProductCard key={product.id} product={product} storeSlug={storeSlug} />
              ))}
            </div>

            {/* Pagination */}
            {pages > 1 && (
              <nav aria-label="Paginación de productos" className="flex flex-wrap justify-center items-center gap-2 mt-12 pb-8">
                {currentPage > 1 && (
                  <Link
                    href={`/${storeSlug}?${new URLSearchParams({
                      ...(category ? { category } : {}),
                      page: String(currentPage - 1),
                    })}`}
                    aria-label="Página anterior"
                    className="h-11 w-11 flex items-center justify-center rounded-full border border-border/50 hover:bg-accent transition-colors"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </Link>
                )}
                
                {getPageWindow(currentPage, pages).map((item, index) => {
                  if (item === "ellipsis") {
                    return <span key={`ellipsis-${index}`} aria-hidden="true" className="flex h-11 w-11 items-center justify-center">…</span>
                  }
                  const p = item
                  const params = new URLSearchParams()
                  if (category) params.set("category", category)
                  if (p > 1) params.set("page", String(p))
                  return (
                    <Link
                      key={p}
                      href={`/${storeSlug}${params.size ? `?${params}` : ""}`}
                      aria-current={p === currentPage ? "page" : undefined}
                      aria-label={`Página ${p}`}
                      className={`h-11 w-11 flex items-center justify-center rounded-full text-sm font-medium transition-all duration-200 ${
                        p === currentPage
                          ? "bg-primary text-primary-foreground shadow-md shadow-primary/20"
                          : "border border-border/50 hover:bg-accent"
                      }`}
                    >
                      {p}
                    </Link>
                  )
                })}
                
                {currentPage < pages && (
                  <Link
                    href={`/${storeSlug}?${new URLSearchParams({
                      ...(category ? { category } : {}),
                      page: String(currentPage + 1),
                    })}`}
                    aria-label="Página siguiente"
                    className="h-11 w-11 flex items-center justify-center rounded-full border border-border/50 hover:bg-accent transition-colors"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </Link>
                )}
              </nav>
            )}
          </>
        )}
        <div className="mt-8 pb-8">
          <StoreContactCard store={store} />
        </div>
      </div>
    </div>
  )
}
