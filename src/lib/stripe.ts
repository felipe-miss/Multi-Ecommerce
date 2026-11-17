import Stripe from "stripe"

import { isStripeTestMode } from "@/lib/stripe-test-mode"

let stripeInstance: Stripe | null = null

export function getStripe(): Stripe {
  if (!stripeInstance) {
    const secretKey = process.env.STRIPE_MODE === "test"
      ? (isStripeTestMode() ? process.env.STRIPE_TEST_SECRET_KEY : undefined)
      : process.env.STRIPE_SECRET_KEY
    if (!secretKey) {
      throw new Error("STRIPE_SECRET_KEY is not set")
    }
    if (process.env.NODE_ENV === "production" && process.env.STRIPE_MODE !== "test" && !secretKey.startsWith("sk_live_")) {
      throw new Error("Producción requiere una STRIPE_SECRET_KEY live")
    }
    stripeInstance = new Stripe(secretKey, {
      typescript: true,
      maxNetworkRetries: 2,
    })
  }
  return stripeInstance
}

// For backward compatibility - lazy getter
export const stripe = {
  get checkout() { return getStripe().checkout },
  get customers() { return getStripe().customers },
  get paymentIntents() { return getStripe().paymentIntents },
  get refunds() { return getStripe().refunds },
  get subscriptions() { return getStripe().subscriptions },
  get billingPortal() { return getStripe().billingPortal },
  get accounts() { return getStripe().accounts },
  get accountLinks() { return getStripe().accountLinks },
  get webhooks() { return getStripe().webhooks },
  get coupons() { return getStripe().coupons },
  get prices() { return getStripe().prices },
  get products() { return getStripe().products },
  get oauth() { return getStripe().oauth },
  get balance() { return getStripe().balance },
  get payouts() { return getStripe().payouts },
  get v2() { return getStripe().v2 },
}

export const COMMISSION_RATE = 0.10

export function calculateOrderAmounts(subtotal: number, commissionRate = COMMISSION_RATE) {
  const commission = subtotal * commissionRate
  const total = subtotal
  const sellerPayout = subtotal - commission
  return { subtotal, commission, total, sellerPayout }
}
