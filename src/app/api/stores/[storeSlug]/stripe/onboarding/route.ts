import { NextResponse } from "next/server"
import { z } from "zod"
import { db } from "@/lib/db"
import { stripe } from "@/lib/stripe"
import { ownedStripeStore, connectOrigin, stripeRequestAllowed, stripeActionLimited } from "@/lib/stripe-connect"
import { managedConsent, isManagedStripeAccount } from "@/lib/stripe-connect-policy"

type Context = { params: Promise<{ storeSlug: string }> }
export async function GET(_req: Request, { params }: Context) {
  const owned = await ownedStripeStore((await params).storeSlug)
  if (!owned) return NextResponse.json({ message: "Acceso denegado" }, { status: 403 })
  if (!owned.store.stripeAccountId) return NextResponse.json({ connected: false, onboarded: false })
  try {
    const account = await stripe.accounts.retrieve(owned.store.stripeAccountId)
    const onboarded = account.details_submitted && account.charges_enabled && account.payouts_enabled
    await db.store.update({ where: { id: owned.store.id }, data: { stripeOnboarded: onboarded } })
    return NextResponse.json({ connected: true, onboarded })
  } catch { return NextResponse.json({ message: "No pudimos consultar Stripe. Reintenta." }, { status: 502 }) }
}

export async function POST(req: Request, { params }: Context) {
  if (!stripeRequestAllowed(req)) return NextResponse.json({ message: "Origen no permitido" }, { status: 403 })
  const { storeSlug } = await params
  const owned = await ownedStripeStore(storeSlug)
  if (!owned) return NextResponse.json({ message: "Solo el propietario puede configurar cobros" }, { status: 403 })
  const limited = stripeActionLimited("onboarding", owned.userId)
  if (limited) return limited
  const body = z.object({ accepted: z.literal(true) }).safeParse(await req.json().catch(()=>null))
  if (!body.success) return NextResponse.json({ message: "Debes aceptar las condiciones de liquidación de los viernes" }, { status: 422 })
  const { store } = owned
  if (store.stripeSettlementMode === "OWN") return NextResponse.json({ message: "Tu tienda ya usa una cuenta propia. Contacta a soporte para cambiarla sin afectar saldos." }, { status: 409 })
  if (!owned.email) return NextResponse.json({ message: "Completa el correo de tu perfil antes de configurar cobros" }, { status: 422 })
  try {
    const accountId = store.stripeAccountId ?? (await stripe.v2.core.accounts.create({
      contact_email: owned.email, display_name: store.name, dashboard: "express", identity: { country: "MX" },
      defaults: { responsibilities: { fees_collector: "application", losses_collector: "application" } },
      configuration: { merchant: { capabilities: { card_payments: { requested: true } } }, recipient: { capabilities: { stripe_balance: { stripe_transfers: { requested: true } } } } },
      metadata: { storeId: store.id },
    }, { idempotencyKey: `managed-account:${store.id}` })).id
    const account = await stripe.accounts.retrieve(accountId)
    if (!isManagedStripeAccount(account)) return NextResponse.json({ message: "Esta conexión no corresponde al cobro administrado en México" }, { status: 409 })
    // Claim the store first: if another request switched it (e.g. to OWN) we must not
    // touch the payout schedule of an account this store no longer controls.
    const saved = await db.store.updateMany({
      where: { id: store.id, stripeSettlementMode: { in: ["LEGACY", "MANAGED"] }, OR: [{ stripeAccountId: null }, { stripeAccountId: account.id }] },
      data: { stripeAccountId: account.id, stripeSettlementMode: "MANAGED", stripeManagedAcceptedAt: new Date(), stripeManagedTermsVersion: managedConsent(true), stripeOnboarded: account.details_submitted && account.charges_enabled && account.payouts_enabled },
    })
    if (!saved.count) return NextResponse.json({ message: "La conexión cambió. Actualiza la página." }, { status: 409 })
    // The owner explicitly accepted before the payout schedule is changed. Idempotent on retry.
    await stripe.accounts.update(account.id, { settings: { payouts: { schedule: { interval: "manual" } } } })
    const origin = connectOrigin(req)
    const link = await stripe.accountLinks.create({ account: account.id, type: "account_onboarding", refresh_url: `${origin}/dashboard/${storeSlug}/settings`, return_url: `${origin}/dashboard/${storeSlug}/settings?stripe=refresh` })
    return NextResponse.json({ url: link.url })
  } catch { return NextResponse.json({ message: "No pudimos abrir el alta administrada. Revisa Connect y reintenta." }, { status: 502 }) }
}
