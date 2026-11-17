import { createHash, timingSafeEqual } from "node:crypto"

/** Constant-time check of `Authorization: Bearer <CRON_SECRET>`; rejects when the secret is missing or too short. */
export function isAuthorizedCron(authorization: string | null, secret = process.env.CRON_SECRET) {
  if (!secret || secret.length < 16 || !authorization) return false
  // Hash both sides so lengths always match and nothing leaks through timing.
  const digest = (value: string) => createHash("sha256").update(value).digest()
  return timingSafeEqual(digest(authorization), digest(`Bearer ${secret}`))
}
