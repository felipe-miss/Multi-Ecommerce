import { NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { db } from "@/lib/db"
import { stripe } from "@/lib/stripe"
import { hashConnectState, connectOrigin } from "@/lib/stripe-connect"
import { isStripeTestMode } from "@/lib/stripe-test-mode"
import { oauthModeMatches } from "@/lib/stripe-connect-policy"

export async function GET(req: Request) {
  const session = await auth()
  if (!session?.user?.id) return NextResponse.json({ message: "Vuelve a iniciar sesión y conecta tu cuenta" }, { status: 401 })
  const url = new URL(req.url)
  const state = url.searchParams.get("state")
  if (!state || !/^[a-f0-9]{64}$/.test(state)) return NextResponse.json({ message: "Conexión inválida o expirada" }, { status: 400 })
  const attempt = await db.stripeConnectAttempt.findUnique({ where: { stateHash: hashConnectState(state) }, include: { store: true } })
  if (!attempt || attempt.userId !== session.user.id || attempt.consumedAt || attempt.expiresAt <= new Date() || attempt.testMode !== isStripeTestMode()) return NextResponse.json({ message: "Conexión inválida o expirada" }, { status: 400 })
  const owner = await db.storeMember.findFirst({ where: { userId: session.user.id, storeId: attempt.storeId, role: "OWNER", store: { deletedAt: null } } })
  if (!owner) return NextResponse.json({ message: "Acceso denegado" }, { status: 403 })
  const claimed = await db.stripeConnectAttempt.updateMany({ where: { id: attempt.id, consumedAt: null, expiresAt: { gt: new Date() } }, data: { consumedAt: new Date() } })
  if (!claimed.count) return NextResponse.json({ message: "Este enlace ya fue utilizado" }, { status: 409 })
  const target = new URL(`/dashboard/${attempt.store.slug}/settings`, connectOrigin(req))
  const finish = (status: string) => { target.searchParams.set("stripe", status); return NextResponse.redirect(target) }
  if (url.searchParams.has("error")) return finish("cancelled")
  const code = url.searchParams.get("code")
  if (!code) return finish("failed")
  try {
    // A reused OAuth authorization code revokes the connection: never retry exchange.
    const token = await stripe.oauth.token({ grant_type: "authorization_code", code }, { maxNetworkRetries: 0 })
    if (!token.stripe_user_id || !oauthModeMatches(token.livemode === true, attempt.testMode) || token.scope !== "read_write") return finish("failed")
    const account = await stripe.accounts.retrieve(token.stripe_user_id)
    if (account.type !== "standard" || account.country !== "MX") return finish("failed")
    const updated = await db.store.updateMany({ where: { id: attempt.storeId, stripeSettlementMode: { in: ["LEGACY", "OWN"] }, OR: [{ stripeAccountId: null }, { stripeAccountId: account.id }] }, data: { stripeAccountId: account.id, stripeSettlementMode: "OWN", stripeOnboarded: account.details_submitted && account.charges_enabled && account.payouts_enabled } })
    return finish(updated.count ? "connected" : "conflict")
  } catch { return finish("failed") }
}
