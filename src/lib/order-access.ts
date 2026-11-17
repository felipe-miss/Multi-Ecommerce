import { createHmac, timingSafeEqual } from "node:crypto"

// Guest buyers have no session, so their order links carry an HMAC of the full order id.
// The short "#ABCD1234" reference shown to people is never enough to open an order.
const PURPOSE = "order-access:v1:"

function getSecret(secret = process.env.AUTH_SECRET) {
  if (!secret) throw new Error("AUTH_SECRET es obligatorio para firmar enlaces de pedido")
  return secret
}

export function createOrderAccessToken(orderId: string, secret?: string) {
  return createHmac("sha256", getSecret(secret)).update(PURPOSE + orderId).digest("base64url").slice(0, 32)
}

export function verifyOrderAccessToken(orderId: string, token: string | null | undefined, secret?: string) {
  if (!token || token.length !== 32) return false
  const expected = Buffer.from(createOrderAccessToken(orderId, secret))
  const received = Buffer.from(token)
  return expected.length === received.length && timingSafeEqual(expected, received)
}

export function buildOrderPath(orderId: string, secret?: string) {
  return `/orders/${encodeURIComponent(orderId)}?t=${createOrderAccessToken(orderId, secret)}`
}
