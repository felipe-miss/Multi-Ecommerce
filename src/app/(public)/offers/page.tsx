import Link from "next/link"
import { ArrowRight, Tag } from "lucide-react"
import { db } from "@/lib/db"
import { ProductCard } from "@/components/products/product-card"
import { Badge } from "@/components/ui/badge"
import { DEFAULT_SHOP_BANNER } from "@/lib/placeholders"
import { buildKeywords } from "@/lib/seo"
import { breadcrumbJsonLd, jsonLdScript } from "@/lib/seo-jsonld"
import { absoluteUrl } from "@/lib/site-url"
import type { Metadata } from "next"

export const metadata: Metadata = {
  title: "Ofertas",
  description: "Productos en oferta disponibles en AionSite Shop.",
  keywords: buildKeywords("Ofertas", ["descuentos", "promociones", "productos rebajados"]),
  alternates: { canonical: "/offers" },
  openGraph: {
    title: "Ofertas | AionSite Shop",
    description: "Productos en oferta disponibles en AionSite Shop.",
    url: "/offers",
    siteName: "AionSite Shop",
    type: "website",
    images: [absoluteUrl(DEFAULT_SHOP_BANNER)],
  },
  twitter: {
    card: "summary_large_image",
    title: "Ofertas | AionSite Shop",
    description: "Productos en oferta disponibles en AionSite Shop.",
    images: [absoluteUrl(DEFAULT_SHOP_BANNER)],
  },
}

export default async function OffersPage() {
  const products = await db.product.findMany({
    where: {
      status: "ACTIVE",
      deletedAt: null,
      comparePrice: { gt: db.product.fields.price },
      store: { isActive: true, deletedAt: null },
      OR: [
        { manageStock: false },
        { manageStock: true, stock: { gt: 0 } },
      ],
    },
    select: {
      id: true,
      storeId: true,
      name: true,
      slug: true,
      price: true,
      comparePrice: true,
      images: true,
      manageStock: true,
      stock: true,
      variantOptions: true,
      store: { select: { name: true, slug: true, primaryColor: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 24,
  })
  const breadcrumbs = breadcrumbJsonLd([
    { name: "Inicio", url: "https://shop.aionsite.com.mx" },
    { name: "Ofertas", url: "https://shop.aionsite.com.mx/offers" },
  ])

  return (
    <div className="container mx-auto px-4 py-12 md:py-16">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(breadcrumbs) }} />
      <Badge variant="secondary" className="mb-4 bg-primary/10 text-primary border-0">
        <Tag className="w-3 h-3 mr-1" />
        Ofertas
      </Badge>
      <h1 className="text-3xl md:text-4xl font-bold mb-3">Productos en oferta</h1>
      <p className="text-muted-foreground text-lg mb-10">Aprovecha precios rebajados en productos seleccionados.</p>
      {products.length > 0 ? (
        <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {products.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      ) : (
        <div className="rounded-2xl border bg-card p-10 text-center">
          <h2 className="font-semibold mb-2">No hay ofertas activas</h2>
          <p className="text-muted-foreground mb-6">Vuelve pronto o explora todos los productos disponibles.</p>
          <Link href="/search" className="inline-flex items-center gap-2 text-sm font-semibold text-primary hover:text-primary/80">
            Ver productos
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      )}
    </div>
  )
}
