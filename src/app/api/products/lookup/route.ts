import { db } from "@/lib/db"
import { NextRequest, NextResponse } from "next/server"

const cuidLike = /^c[a-z0-9]{24}$/i

export async function GET(request: NextRequest) {
  const rawIds = request.nextUrl.searchParams.get("ids")
  const requested = rawIds?.split(",").map((id) => id.trim()).filter(Boolean) ?? []
  const ids = [...new Set(requested.filter((id) => cuidLike.test(id)))]

  if (requested.length === 0 || requested.length > 100 || ids.length === 0) {
    return NextResponse.json({ message: "Envía entre 1 y 100 identificadores de producto válidos" }, { status: 400 })
  }

  const products = await db.product.findMany({
    where: {
      id: { in: ids },
      status: "ACTIVE",
      deletedAt: null,
      store: { isActive: true, deletedAt: null },
    },
    select: {
      id: true,
      name: true,
      slug: true,
      price: true,
      comparePrice: true,
      images: true,
      manageStock: true,
      stock: true,
      store: { select: { slug: true, name: true } },
    },
  })

  return NextResponse.json(
    { products: products.map((product) => ({ ...product, images: product.images.slice(0, 1) })) },
    { headers: { "Cache-Control": "public, max-age=60, s-maxage=60" } },
  )
}
