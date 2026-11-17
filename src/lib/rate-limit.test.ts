import { test } from "node:test"
import assert from "node:assert/strict"
import { checkRateLimit, rateLimitEntryCount } from "./rate-limit"

test("bloquea al superar el límite dentro de la ventana", () => {
  const key = `t-limit-${Math.random()}`
  assert.equal(checkRateLimit(key, 2, 60_000).allowed, true)
  assert.equal(checkRateLimit(key, 2, 60_000).allowed, true)
  assert.equal(checkRateLimit(key, 2, 60_000).allowed, false)
})

test("la memoria no crece sin límite con muchas claves distintas", () => {
  for (let i = 0; i < 12_000; i++) checkRateLimit(`t-flood-${i}`, 5, 60_000)
  assert.ok(rateLimitEntryCount() <= 10_000)
})
