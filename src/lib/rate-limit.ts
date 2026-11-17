type RateLimitEntry = { count: number; resetAt: number }

const entries = new Map<string, RateLimitEntry>()

export function getClientAddress(request: Request) {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
    ?? request.headers.get("x-real-ip")
    ?? "unknown"
}

// Without pruning, every distinct IP/key stays in memory forever on long-lived instances.
const MAX_ENTRIES = 10_000
let lastSweep = 0

function sweep(now: number) {
  if (now - lastSweep < 60_000 && entries.size < MAX_ENTRIES) return
  lastSweep = now
  for (const [key, entry] of entries) if (entry.resetAt <= now) entries.delete(key)
  // Still full (attack with many live keys): drop the oldest insertions first.
  for (const key of entries.keys()) {
    if (entries.size < MAX_ENTRIES) break
    entries.delete(key)
  }
}

export function rateLimitEntryCount() {
  return entries.size
}

export function checkRateLimit(key: string, limit: number, windowMs: number) {
  const now = Date.now()
  sweep(now)
  const current = entries.get(key)
  if (!current || current.resetAt <= now) {
    entries.set(key, { count: 1, resetAt: now + windowMs })
    return { allowed: true, retryAfter: Math.ceil(windowMs / 1000) }
  }

  current.count += 1
  if (current.count > limit) {
    return { allowed: false, retryAfter: Math.max(1, Math.ceil((current.resetAt - now) / 1000)) }
  }

  return { allowed: true, retryAfter: Math.ceil((current.resetAt - now) / 1000) }
}

