import assert from "node:assert/strict"
import test from "node:test"
import {
  COUPON_STATUS_LABELS,
  formatCouponUsage,
  formatCouponValue,
  getCouponStatus,
  validateCouponWindow,
} from "./coupon-status"

const now = new Date("2026-12-17T12:00:00.000Z")
const base = { isActive: true, maxRedemptions: null, redeemedCount: 0, startsAt: null, endsAt: null }

test("clasifica el estado del cupón según su ventana y uso", () => {
  assert.equal(getCouponStatus(base, now), "active")
  assert.equal(getCouponStatus({ ...base, startsAt: "2026-12-17T13:00:00.000Z" }, now), "scheduled")
  assert.equal(getCouponStatus({ ...base, endsAt: now }, now), "expired")
  assert.equal(getCouponStatus({ ...base, maxRedemptions: 3, redeemedCount: 3 }, now), "exhausted")
  assert.equal(getCouponStatus({ ...base, isActive: false }, now), "paused")
  assert.equal(COUPON_STATUS_LABELS.active, "Activo")
})

test("formatea valor, usos y ventana", () => {
  assert.equal(formatCouponValue("PERCENTAGE", 10), "10% de descuento")
  assert.equal(formatCouponValue("FIXED", 50), "$50.00 de descuento")
  assert.equal(formatCouponUsage(3, 10), "3 de 10 usos")
  assert.equal(formatCouponUsage(1, null), "1 uso")
  assert.equal(validateCouponWindow("2026-12-18T00:00:00.000Z", "2026-12-17T00:00:00.000Z"), "La fecha de fin debe ser posterior a la de inicio")
  assert.equal(validateCouponWindow(null, "2026-12-17T00:00:00.000Z"), null)
})
