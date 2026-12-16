import assert from "node:assert/strict"
import test from "node:test"
import { getDiscountPercent } from "./discount"

test("only a higher previous price counts as a discount", () => {
  assert.equal(getDiscountPercent(75, 100), 25)
  assert.equal(getDiscountPercent(99.9, 100), 1)
  assert.equal(getDiscountPercent(100, 100), null)
  assert.equal(getDiscountPercent(100, 80), null)
  assert.equal(getDiscountPercent(100, null), null)
  assert.equal(getDiscountPercent(100), null)
  assert.equal(getDiscountPercent(Number.NaN, 100), null)
})
