import { randomBytes } from "node:crypto"
import { NextResponse } from "next/server"
import { db } from "@/lib/db"
import { stripe } from "@/lib/stripe"
import { ownedStripeStore, hashConnectState, connectOrigin, stripeRequestAllowed, stripeActionLimited } from "@/lib/stripe-connect"
import { isStripeTestMode } from "@/lib/stripe-test-mode"

export async function POST(req: Request, { params }: { params: Promise<{ storeSlug: string }> }) {
  if (!stripeRequestAllowed(req)) return NextResponse.json({ message: "Origen no permitido" }, { status: 403 })
  const owned = await ownedStripeStore((await params).storeSlug)
  if (!owned) return NextResponse.json({ message: "Solo el propietario puede conectar su cuenta" }, { status: 403 })
  const limited = stripeActionLimited("oauth", owned.userId)
  if (limited) return limited
  if (owned.store.stripeAccountId && owned.store.stripeSettlementMode !== "OWN") return NextResponse.json({ message: "Tu tienda ya tiene otra conexión. Contacta a soporte para cambiarla sin afectar saldos." }, { status: 409 })
  const testMode = isStripeTestMode()
  const clientId = testMode ? process.env.STRIPE_TEST_CONNECT_CLIENT_ID : process.env.STRIPE_CONNECT_CLIENT_ID
  if (!clientId?.startsWith("ca_")) return NextResponse.json({ message: "Falta configurar la conexión de cuentas propias en AionSite. Contacta a soporte." }, { status: 503 })
  const state = randomBytes(32).toString("hex")
  await db.stripeConnectAttempt.create({ data: { stateHash: hashConnectState(state), storeId: owned.store.id, userId: owned.userId, testMode, expiresAt: new Date(Date.now()+10*60*1000) } })
  const url = stripe.oauth.authorizeUrl({ client_id: clientId, scope: "read_write", response_type: "code", state, redirect_uri: `${connectOrigin(req)}/api/stripe/connect/callback` })
  return NextResponse.json({ url })
}
