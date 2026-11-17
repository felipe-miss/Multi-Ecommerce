import { createHash } from "node:crypto"
import { auth } from "@/lib/auth"
import { db } from "@/lib/db"
import { NextResponse } from "next/server"
import { checkRateLimit } from "@/lib/rate-limit"

export async function ownedStripeStore(slug: string) {
  const session = await auth()
  if (!session?.user?.id) return null
  const member = await db.storeMember.findFirst({ where: { userId: session.user.id, role: "OWNER", store: { slug, deletedAt: null } }, include: { store: true } })
  return member ? { userId: session.user.id, email: session.user.email, store: member.store } : null
}
export const hashConnectState = (state: string) => createHash("sha256").update(state).digest("hex")
export function stripeRequestAllowed(req: Request) {
  const origin=req.headers.get('origin')
  return req.headers.get('sec-fetch-site') !== 'cross-site' && (!origin || origin === new URL(req.url).origin)
}
/** Caps calls that create Stripe objects (accounts, OAuth states, refunds, payouts). Returns a 429 response or null. */
export function stripeActionLimited(scope: string, key: string, limit = 10, windowMs = 60_000) {
  const result = checkRateLimit(`stripe:${scope}:${key}`, limit, windowMs)
  return result.allowed ? null : NextResponse.json({ message: "Demasiados intentos. Espera un momento y reintenta." }, { status: 429, headers: { "Retry-After": String(result.retryAfter) } })
}
export function connectOrigin(req: Request) {
  const origin = new URL(process.env.NEXT_PUBLIC_APP_URL ?? process.env.AUTH_URL ?? req.url).origin
  if (process.env.NODE_ENV === "production" && !origin.startsWith("https://")) throw new Error("Stripe requiere HTTPS")
  return origin
}
