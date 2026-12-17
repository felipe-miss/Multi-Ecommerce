import { ProductSelectionProvider, ProductGallery } from "@/components/products/product-selection"
import { plural } from "@/lib/plural"
import { notFound } from "next/navigation"
import Image from "next/image"
import Link from "next/link"
import { ChevronLeft, CheckCircle2, Package, Shield, Star } from "lucide-react"
import type { Metadata } from "next"
import { cache } from "react"
import { db } from "@/lib/db"
import { formatPrice } from "@/lib/utils"
import { Badge } from "@/components/ui/badge"
import { Separator } from "@/components/ui/separator"
import { AddToCartButton } from "@/components/products/add-to-cart-button"
import { ReviewForm } from "@/components/products/review-form"
import { auth } from "@/lib/auth"
import { DEFAULT_PRODUCT_IMAGE, DEFAULT_SHOP_ICON } from "@/lib/placeholders"
import { buildKeywords } from "@/lib/seo"
import { breadcrumbJsonLd, jsonLdScript, productJsonLd } from "@/lib/seo-jsonld"
import { siteUrl } from "@/lib/site-url"
import { PAYMENT_METHOD_LABELS } from "@/lib/payment-methods"
import { getDiscountPercent } from "@/lib/discount"
import { isLocalDeliveryConfigured } from "@/lib/delivery"
import { buildProductInquiryUrl } from "@/lib/product-inquiry"
import { ProductCard } from "@/components/products/product-card"
import { summarizeRatings } from "@/lib/review-summary"

const getProduct = cache(async (storeSlug: string, productSlug: string) => {
  return db.product.findFirst({
    where: {
      slug: productSlug,
      status: "ACTIVE",
      deletedAt: null,
      store: { slug: storeSlug, isActive: true, deletedAt: null },
    },
    include: {
      store: {
        select: {
          name: true,
          slug: true,
          logoUrl: true,
          phone: true,
          address: true,
          deliveryZone: true,
          deliveryFee: true,
          latitude: true,
          longitude: true,
          primaryColor: true,
          isVerified: true,
          stripeOnboarded: true,
          stripePaymentsEnabled: true,
          cashOnDeliveryEnabled: true,
          transferEnabled: true,
          city: { select: { name: true, state: true } },
        },
      },
      category: true,
      reviews: {
        include: { user: { select: { name: true, image: true } } },
        orderBy: { createdAt: "desc" },
        take: 10,
      },
      _count: { select: { reviews: true } },
    },
  })
})

export async function generateMetadata({
  params,
}: {
  params: Promise<{ storeSlug: string; productSlug: string }>
}): Promise<Metadata> {
  const { storeSlug, productSlug } = await params
  const product = await getProduct(storeSlug, productSlug)
  if (!product) return { title: "Producto no encontrado" }

  const location = product.store.city ? [product.store.city.name, product.store.city.state].filter(Boolean).join(", ") : ""
  const description = product.description
    ?? `${product.name} de ${product.category.name} en ${product.store.name}${location ? `, ${location}` : ""}. Disponible en AionSite Shop.`
  const canonical = `/${product.store.slug}/${product.slug}`
  const primaryImage = product.images[0] || DEFAULT_PRODUCT_IMAGE
  const imageUrl = /^https?:\/\//i.test(primaryImage) ? primaryImage : `${siteUrl}${primaryImage.startsWith("/") ? primaryImage : `/${primaryImage}`}`

  return {
    title: `${product.name} | ${product.store.name}`,
    description,
    keywords: buildKeywords(product.name, [product.category.name, product.store.name, "producto local", "tienda online"]),
    alternates: { canonical },
    openGraph: {
      title: `${product.name} | ${product.store.name}`,
      description,
      url: canonical,
      images: [imageUrl],
    },
    twitter: {
      card: "summary_large_image",
      title: `${product.name} | ${product.store.name}`,
      description,
      images: [imageUrl],
    },
  }
}

export default async function StoreProductPage({
  params,
}: {
  params: Promise<{ storeSlug: string; productSlug: string }>
}) {
  const { storeSlug, productSlug } = await params
  const session = await auth()
  const product = await getProduct(storeSlug, productSlug)
  if (!product) notFound()

  const [ratingAggregate, ratingGroups, deliveredPurchase, ownReview] = await Promise.all([
    db.review.aggregate({ where: { productId: product.id }, _avg: { rating: true } }),
    db.review.groupBy({ where: { productId: product.id }, by: ["rating"], _count: { _all: true } }),
    session?.user.id
      ? db.orderItem.findFirst({
          where: { productId: product.id, order: { customerId: session.user.id, status: "DELIVERED", deletedAt: null } },
          select: { id: true },
        })
      : null,
    session?.user.id
      ? db.review.findUnique({
          where: { userId_productId: { userId: session.user.id, productId: product.id } },
          select: { rating: true, comment: true },
        })
      : null,
  ])

  const [relatedByCategory, relatedOther] = await Promise.all([
    db.product.findMany({
      where: {
        storeId: product.storeId,
        categoryId: product.categoryId,
        id: { not: product.id },
        status: "ACTIVE",
        deletedAt: null,
        OR: [{ manageStock: false }, { manageStock: true, stock: { gt: 0 } }],
      },
      select: {
        id: true, name: true, slug: true, storeId: true, price: true, comparePrice: true,
        images: true, manageStock: true, stock: true, variantOptions: true,
        store: { select: { name: true, slug: true, primaryColor: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 4,
    }),
    db.product.findMany({
      where: {
        storeId: product.storeId,
        categoryId: { not: product.categoryId },
        id: { not: product.id },
        status: "ACTIVE",
        deletedAt: null,
        OR: [{ manageStock: false }, { manageStock: true, stock: { gt: 0 } }],
      },
      select: {
        id: true, name: true, slug: true, storeId: true, price: true, comparePrice: true,
        images: true, manageStock: true, stock: true, variantOptions: true,
        store: { select: { name: true, slug: true, primaryColor: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 4,
    }),
  ])
  const relatedProducts = [...relatedByCategory, ...relatedOther].slice(0, 4)
  const ratingSummary = summarizeRatings(ratingGroups.flatMap(({ rating, _count }) => Array(_count._all).fill(rating)))
  const avgRating = ratingAggregate._avg.rating ?? 0
  const discount = getDiscountPercent(product.price, product.comparePrice)
  const stockLabel = product.manageStock
    ? (product.stock > 0 ? plural(product.stock, "disponible", "disponibles") : "Agotado")
    : "Disponible"
  const productUrl = `${siteUrl}/${product.store.slug}/${product.slug}`
  const whatsappUrl = buildProductInquiryUrl({ phone: product.store.phone, productName: product.name, productUrl })
  const breadcrumbs = breadcrumbJsonLd([
    { name: "Inicio", url: "https://shop.aionsite.com.mx" },
    { name: product.store.name, url: `https://shop.aionsite.com.mx/${product.store.slug}` },
    { name: product.name, url: `https://shop.aionsite.com.mx/${product.store.slug}/${product.slug}` },
  ])
  const availability = product.manageStock && product.stock <= 0 ? "OutOfStock" : "InStock"
  const paymentMethodLabels = [
    product.store.stripeOnboarded && product.store.stripePaymentsEnabled ? PAYMENT_METHOD_LABELS.STRIPE : null,
    product.store.cashOnDeliveryEnabled ? PAYMENT_METHOD_LABELS.CASH_ON_DELIVERY : null,
    product.store.transferEnabled ? PAYMENT_METHOD_LABELS.TRANSFER : null,
  ].filter((label): label is string => Boolean(label))

  return (
    <div className="relative overflow-hidden">
      <div className="absolute inset-0 gradient-hero" />
      <div className="absolute inset-0 surface-grid opacity-35" />
      <div className="container mx-auto px-4 py-8 relative">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(breadcrumbs) }} />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: jsonLdScript(
              productJsonLd({
                name: product.name,
                description: product.description ?? `${product.name} de ${product.category.name} en ${product.store.name}.`,
                images: product.images.length > 0 ? product.images : [DEFAULT_PRODUCT_IMAGE],
                sku: product.sku ?? null,
                price: product.price,
                availability,
                url: `https://shop.aionsite.com.mx/${product.store.slug}/${product.slug}`,
                categoryName: product.category.name,
                storeName: product.store.name,
                storeUrl: `https://shop.aionsite.com.mx/${product.store.slug}`,
              }),
            ),
          }}
        />

        <Link
          href={`/${storeSlug}`}
          className="mb-6 inline-flex items-center gap-2 rounded-full border border-border/60 bg-background/80 px-4 py-2 text-sm font-medium text-muted-foreground backdrop-blur transition-colors hover:text-foreground"
        >
          <ChevronLeft className="h-4 w-4" />
          Volver a {product.store.name}
        </Link>

        <ProductSelectionProvider variantOptions={product.variantOptions}><div className="grid gap-8 lg:grid-cols-[1.05fr_0.95fr]">
          <ProductGallery name={product.name} images={product.images} variantOptions={product.variantOptions} />

          <div className="space-y-5 rounded-[2rem] border border-border/60 bg-background/90 p-6 shadow-sm backdrop-blur">
            <div className="flex flex-wrap gap-2">
              <Badge variant="secondary" className="bg-primary/10 text-primary border-0">{product.category.name}</Badge>
              {product.store.isVerified && (
                <Badge variant="secondary" className="gap-1 bg-success/10 text-success border-0">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Verificada
                </Badge>
              )}
            </div>

            <div>
              <h1 className="editorial-title text-4xl md:text-5xl">{product.name}</h1>
              {product._count.reviews > 0 && (
                <div className="mt-3 flex items-center gap-2 text-sm text-muted-foreground">
                  <div className="flex">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <Star key={s} className={`h-4 w-4 ${s <= avgRating ? "fill-amber-400 text-amber-400" : "text-muted-foreground/30"}`} />
                    ))}
                  </div>
                  <span>({plural(product._count.reviews, "reseña")})</span>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-end gap-3">
              <span className="text-4xl font-semibold">{formatPrice(product.price)}</span>
              {discount !== null && (
                <>
                  <span className="text-lg text-muted-foreground line-through">{formatPrice(product.comparePrice ?? product.price)}</span>
                  <Badge className="rounded-full bg-primary text-primary-foreground">-{discount}%</Badge>
                </>
              )}
            </div>

            <div className="rounded-3xl border border-border/60 bg-card p-4">
              <div className="flex items-center gap-2 text-sm">
                <Package className="h-4 w-4 text-muted-foreground" />
                <span>{stockLabel}</span>
              </div>
              <div className="mt-3 space-y-2 text-sm text-muted-foreground">
                <p>Recoge en tienda{product.store.address ? `: ${product.store.address}` : ""}</p>
                {isLocalDeliveryConfigured(product.store) && (
                  <p>Entrega a domicilio: {product.store.deliveryZone} · {product.store.deliveryFee ? formatPrice(product.store.deliveryFee) : "Gratis"}</p>
                )}
              </div>
              {product.store.stripeOnboarded && product.store.stripePaymentsEnabled && <div className="mt-3 flex items-center gap-2 text-sm text-muted-foreground">
                <Shield className="h-4 w-4" />
                Pago con tarjeta procesado por Stripe
              </div>}
            </div>

            <AddToCartButton
              product={{
                id: product.id,
                name: product.name,
                price: product.price,
                images: product.images,
                stock: product.stock,
                manageStock: product.manageStock,
                storeId: product.storeId,
                store: { name: product.store.name },
                variantOptions: product.variantOptions,
              }}
            />
            {whatsappUrl && (
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-11 w-full items-center justify-center rounded-md border border-primary px-4 py-2 text-center text-sm font-medium text-primary transition-colors hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                Preguntar por WhatsApp
              </a>
            )}

            <div className="rounded-3xl border border-border/60 bg-muted/30 p-4">
              <p className="text-sm font-semibold">Vendedor</p>
              <Link href={`/${product.store.slug}`} className="mt-3 flex items-center gap-3">
                <div className="relative h-12 w-12 overflow-hidden rounded-2xl border border-border/60 bg-background">
                  <Image
                    src={product.store.logoUrl || DEFAULT_SHOP_ICON}
                    alt={product.store.logoUrl ? product.store.name : `Icono genérico de ${product.store.name}`}
                    fill
                    className="object-cover"
                  />
                </div>
                <div className="min-w-0">
                  <p className="flex items-center gap-2 font-semibold">
                    <span className="truncate">{product.store.name}</span>
                    {product.store.isVerified && <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary">Verificada</span>}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {paymentMethodLabels.length > 0 && `Acepta: ${paymentMethodLabels.join(" · ")}`}
                  </p>
                </div>
              </Link>
            </div>

            {product.description && (
              <div className="rounded-3xl border border-border/60 bg-card p-5">
                <h2 className="text-lg font-semibold">Descripción</h2>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-7 text-muted-foreground">{product.description}</p>
              </div>
            )}

            {session?.user && deliveredPurchase ? (
              <div className="rounded-3xl border border-border/60 bg-card p-5">
                <ReviewForm productId={product.id} initialRating={ownReview?.rating} initialComment={ownReview?.comment} />
              </div>
            ) : session?.user ? (
              <div className="rounded-3xl border border-border/60 bg-card p-5 text-sm text-muted-foreground">
                Podrás dejar una reseña cuando tu pedido haya sido entregado.
              </div>
            ) : (
              <div className="rounded-3xl border border-border/60 bg-card p-5 text-sm text-muted-foreground">
                Inicia sesión para dejar una reseña.
              </div>
            )}
          </div>
        </div>

        </ProductSelectionProvider>
        <div className="mt-10">
          {ratingSummary.total > 0 && (
            <div className="space-y-5">
              <div className="flex items-center justify-between gap-4">
                <h2 className="editorial-title text-3xl md:text-4xl">Reseñas</h2>
                <span className="text-sm text-muted-foreground">{plural(ratingSummary.total, "opinión", "opiniones")}</span>
              </div>
              <div className="rounded-3xl border border-border/60 bg-background p-5 shadow-sm">
                <div className="flex flex-wrap items-baseline gap-3">
                  <span className="text-3xl font-semibold">{ratingSummary.average.toFixed(1)}</span>
                  <span className="text-sm text-muted-foreground">de 5 · {plural(ratingSummary.total, "reseña", "reseñas")}</span>
                </div>
                <div className="mt-4 space-y-2">
                  {[5, 4, 3, 2, 1].map((rating) => (
                    <div key={rating} className="grid grid-cols-[auto_1fr] items-center gap-2 text-sm">
                      <span>{rating === 1 ? "1 estrella" : `${rating} estrellas`}: {ratingSummary.counts[rating as 1 | 2 | 3 | 4 | 5]}</span>
                      <div className="h-2 rounded-full bg-muted" aria-hidden="true">
                        <div className="h-2 rounded-full bg-amber-400" style={{ width: `${ratingSummary.total ? (ratingSummary.counts[rating as 1 | 2 | 3 | 4 | 5] / ratingSummary.total) * 100 : 0}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              <div className="grid gap-4 md:grid-cols-2">
                {product.reviews.map((review) => (
                  <div key={review.id} className="rounded-3xl border border-border/60 bg-background p-5 shadow-sm">
                    <div className="mb-3 flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 font-semibold text-primary">
                        {review.user.name?.[0]}
                      </div>
                      <div>
                        <p className="font-semibold">{review.user.name}</p>
                        <div className="flex">
                          {[1, 2, 3, 4, 5].map((s) => (
                            <Star key={s} className={`h-3.5 w-3.5 ${s <= review.rating ? "fill-amber-400 text-amber-400" : "text-muted-foreground/30"}`} />
                          ))}
                        </div>
                      </div>
                    </div>
                    {review.comment && <p className="text-sm leading-7 text-muted-foreground">{review.comment}</p>}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
        {relatedProducts.length > 0 && (
          <section className="mt-10" aria-labelledby="more-products-title">
            <div className="mb-5 flex items-center justify-between gap-4">
              <h2 id="more-products-title" className="editorial-title text-3xl md:text-4xl">Más de {product.store.name}</h2>
              <Link href={`/${product.store.slug}`} className="min-h-11 inline-flex items-center rounded-md px-2 text-sm font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                Ver todos
              </Link>
            </div>
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              {relatedProducts.map((relatedProduct) => (
                <ProductCard key={relatedProduct.id} product={relatedProduct} storeSlug={product.store.slug} />
              ))}
            </div>
          </section>
        )}
        <Separator className="my-10" />
      </div>
    </div>
  )
}
