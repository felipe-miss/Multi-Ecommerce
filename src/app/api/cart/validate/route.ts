import { NextResponse } from "next/server"
import { z } from "zod"
import { db } from "@/lib/db"
import { validateCartLines } from "@/lib/cart-validation"
import { checkRateLimit, getClientAddress } from "@/lib/rate-limit"

const schema = z.object({
  items: z.array(z.object({
    id: z.string().min(1).max(300),
    productId: z.string().min(1).max(100),
    storeId: z.string().min(1).max(100),
    quantity: z.number().int().min(1).max(10_000),
    variantSelection: z.array(z.object({ name: z.string().min(1).max(40), value: z.string().min(1).max(40) })).max(5).default([]),
  })).min(1).max(100),
})

export async function POST(request: Request) {
  const limit = checkRateLimit(`cart-validate:${getClientAddress(request)}`, 60, 60_000)
  if (!limit.allowed) return NextResponse.json({ message: "Espera un momento" }, { status: 429, headers: { "Retry-After": String(limit.retryAfter) } })
  const parsed = schema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ message: "Carrito inválido" }, { status: 422 })
  const products = await db.product.findMany({
    where: { id: { in: [...new Set(parsed.data.items.map((item) => item.productId))] }, status: "ACTIVE", deletedAt: null },
    select: { id: true, storeId: true, name: true, price: true, stock: true, manageStock: true, variantOptions: true, store: { select: { name: true, isActive: true, deletedAt: true } } },
  })
  return NextResponse.json({ items: validateCartLines(parsed.data.items, products) }, { headers: { "Cache-Control": "no-store" } })
}
