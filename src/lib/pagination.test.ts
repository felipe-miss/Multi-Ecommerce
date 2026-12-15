import assert from "node:assert/strict"
import test from "node:test"
import { clampPage, firstParam, getPageWindow, parsePageParam } from "./pagination"

test("parsePageParam accepts only the first safe positive integer", () => {
  assert.equal(parsePageParam("3"), 3)
  assert.equal(parsePageParam(["2", "4"]), 2)
  assert.equal(parsePageParam("1.5"), 1)
  assert.equal(parsePageParam("0"), 1)
  assert.equal(parsePageParam("abc"), 1)
})

test("clampPage keeps pages within the available range", () => {
  assert.equal(clampPage(3, 5), 3)
  assert.equal(clampPage(0, 5), 1)
  assert.equal(clampPage(9, 5), 5)
})

test("getPageWindow includes endpoints and ellipses", () => {
  assert.deepEqual(getPageWindow(1, 5), [1, 2, 3, 4, 5])
  assert.deepEqual(getPageWindow(5, 10), [1, "ellipsis", 4, 5, 6, "ellipsis", 10])
  assert.equal(firstParam(["ropa", "hogar"]), "ropa")
})
