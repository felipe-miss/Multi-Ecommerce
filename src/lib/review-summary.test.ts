import assert from "node:assert/strict"
import test from "node:test"
import { ratingLabel, summarizeRatings } from "./review-summary"

test("summarizeRatings ignores invalid ratings and calculates the summary", () => {
  assert.deepEqual(summarizeRatings([5, 4, 4, 2, 0, 6, 2.5]), {
    average: 3.8,
    total: 4,
    counts: { 1: 0, 2: 1, 3: 0, 4: 2, 5: 1 },
  })
})

test("summarizeRatings returns an empty summary without ratings", () => {
  assert.deepEqual(summarizeRatings([]), {
    average: 0,
    total: 0,
    counts: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
  })
})

test("ratingLabel describes the selected rating", () => {
  assert.equal(ratingLabel(4), "4 de 5 estrellas")
})
