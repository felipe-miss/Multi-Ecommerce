import { config } from "dotenv"
import { randomUUID } from "node:crypto"
import { writeFileSync } from "node:fs"
import bcrypt from "bcryptjs"
import Stripe from "stripe"
import { db } from "../src/lib/db"
config({ path: ".env.local", quiet: true })

async function main() {
  const url = new URL(process.env.STRIPE_TEST_DATABASE_URL ?? "postgres://invalid")
  if (process.env.STRIPE_MODE !== "test" || url.hostname !== "localhost" || url.pathname !== "/shop_aionsite_test") throw new Error("Solo TEST local")
  const stripe = new Stripe(process.env.STRIPE_TEST_SECRET_KEY!)
  const origin = "http://localhost:1500"
  const store = await db.store.findUniqueOrThrow({ where: { slug: "isla-papel" } })
  const product = await db.product.findUniqueOrThrow({ where: { storeId_slug: { storeId: store.id, slug: "foamy-diamantado" } } })
  const offline = []
  for (const paymentMethod of ["CASH_ON_DELIVERY", "TRANSFER"]) {
    const response = await fetch(`${origin}/api/checkout`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
      checkoutToken: randomUUID(), storeId: store.id, paymentMethod, deliveryMethod: "PICKUP", expectedTotal: 10,
      customerInfo: { fullName: "Comprador TEST", email: "guest-offline@example.com", phone: "5555555555", city: "Ciudad del Carmen" },
      items: [{ id: randomUUID(), productId: product.id, quantity: 1, variantSelection: [{ name: "Color", value: "Verde" }] }],
    }) })
    const result = await response.json()
    if (!response.ok || !result.url) throw new Error(`Fallo ${paymentMethod}: ${response.status} ${result.message ?? ""}`)
    const id = new URL(result.url).searchParams.get("order_id")!
    const order = await db.order.findUniqueOrThrow({ where: { id } })
    if (order.customerId !== null || order.paymentMethod !== paymentMethod || order.total !== 10) throw new Error("Pedido offline incompatible")
    offline.push({ paymentMethod, orderId: id, status: order.status, transferCode: order.transferCode, guest: true })
  }
  const password = randomUUID()
  const owner = await db.user.upsert({ where: { email: "owner-test@example.com" }, update: { password: await bcrypt.hash(password, 10) }, create: { email: "owner-test@example.com", name: "Vendedor TEST", password: await bcrypt.hash(password, 10) } })
  const billingStore = await db.store.upsert({ where: { slug: "suscripciones-test" }, update: {}, create: { slug: "suscripciones-test", name: "Suscripciones TEST" } })
  await db.storeMember.upsert({ where: { storeId_userId: { storeId: billingStore.id, userId: owner.id } }, update: {}, create: { storeId: billingStore.id, userId: owner.id, role: "OWNER" } })
  const jar = new Map<string, string>()
  const remember = (response: Response) => { for (const cookie of response.headers.getSetCookie()) { const pair = cookie.split(";")[0]; const i = pair.indexOf("="); jar.set(pair.slice(0, i), pair.slice(i + 1)) } }
  const cookieHeader = () => [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ")
  const csrfResponse = await fetch(`${origin}/api/auth/csrf`)
  remember(csrfResponse)
  const { csrfToken } = await csrfResponse.json()
  const login = await fetch(`${origin}/api/auth/callback/credentials`, { method: "POST", redirect: "manual", headers: { "Content-Type": "application/x-www-form-urlencoded", Cookie: cookieHeader(), "X-Auth-Return-Redirect": "1" }, body: new URLSearchParams({ csrfToken, identifier: owner.email, password, callbackUrl: `${origin}/dashboard` }) })
  remember(login)
  const session = await fetch(`${origin}/api/auth/session`, { headers: { Cookie: cookieHeader() } }).then(r => r.json())
  if (session.user?.id !== owner.id) throw new Error("No se pudo autenticar al vendedor TEST")
  const offers = []
  for (const slug of ["starter-promo", "pro-promo", "business-promo", "agency-promo"]) {
    const plan = await db.plan.findUniqueOrThrow({ where: { slug } })
    const response = await fetch(`${origin}/api/stores/suscripciones-test/subscription`, { method: "POST", headers: { "Content-Type": "application/json", Cookie: cookieHeader() }, body: JSON.stringify({ action: "checkout", planId: plan.id, checkoutToken: randomUUID() }) })
    const result = await response.json()
    if (!response.ok || !result.url) throw new Error(`Fallo promoción ${slug}: ${response.status} ${result.message ?? ""}`)
    const sessionId = result.url.match(/cs_test_[A-Za-z0-9]+/)?.[0]
    if (!sessionId) throw new Error("Checkout no TEST")
    const checkout = await stripe.checkout.sessions.retrieve(sessionId)
    if (checkout.livemode || checkout.amount_total !== Math.round(plan.priceMonthly * 100)) throw new Error("Importe promo incompatible")
    offers.push({ slug, amountMxn: checkout.amount_total / 100, livemode: checkout.livemode, maxProducts: plan.maxProducts, maxOrdersMonth: plan.maxOrdersMonth, commissionRate: plan.commissionRate })
  }
  const coupon = await stripe.coupons.retrieve("LANZAMIENTO20")
  if (coupon.percent_off !== 20 || coupon.duration !== "repeating" || coupon.duration_in_months !== 3) throw new Error("Cupón incompatible")
  const evidence = { offline, offers, coupon: { code: coupon.id, percentOff: coupon.percent_off, months: coupon.duration_in_months, livemode: coupon.livemode } }
  writeFileSync("outputs/promo-api-verification.json", JSON.stringify(evidence, null, 2))
  console.log(JSON.stringify(evidence))
}
main().finally(() => db.$disconnect()).catch(error => { console.error(error.message); process.exitCode = 1 })
