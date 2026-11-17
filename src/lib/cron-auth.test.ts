import { test } from "node:test"
import assert from "node:assert/strict"
import { isAuthorizedCron } from "./cron-auth"

const secret = "s".repeat(32)

test("acepta solo el Bearer exacto", () => {
  assert.equal(isAuthorizedCron(`Bearer ${secret}`, secret), true)
  assert.equal(isAuthorizedCron(`Bearer ${secret}x`, secret), false)
  assert.equal(isAuthorizedCron(secret, secret), false)
  assert.equal(isAuthorizedCron(null, secret), false)
})

test("rechaza si el secreto falta o es demasiado corto", () => {
  assert.equal(isAuthorizedCron("Bearer ", undefined), false)
  assert.equal(isAuthorizedCron("Bearer short", "short"), false)
})
