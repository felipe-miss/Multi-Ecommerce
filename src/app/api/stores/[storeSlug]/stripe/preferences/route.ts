import { NextResponse } from "next/server"
import { z } from "zod"
import { db } from "@/lib/db"
import { ownedStripeStore, stripeRequestAllowed } from "@/lib/stripe-connect"

export async function PATCH(req: Request, { params }: { params: Promise<{ storeSlug: string }> }) {
  if (!stripeRequestAllowed(req)) return NextResponse.json({ message: "Origen no permitido" }, { status: 403 })
  const owned = await ownedStripeStore((await params).storeSlug)
  if (!owned) return NextResponse.json({ message: "Solo el propietario puede configurar cobros" }, { status: 403 })
  const parsed = z.object({ enabled: z.boolean() }).safeParse(await req.json().catch(()=>null))
  if (!parsed.success) return NextResponse.json({ message: "Configuración inválida" }, { status: 422 })
  await db.store.update({ where: { id: owned.store.id }, data: { stripePaymentsEnabled: parsed.data.enabled } })
  return NextResponse.json({ enabled: parsed.data.enabled })
}
