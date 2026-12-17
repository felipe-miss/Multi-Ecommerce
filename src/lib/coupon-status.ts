import { plural } from "./plural"
import { formatPrice } from "./utils"

export type CouponStatus = "active" | "scheduled" | "expired" | "exhausted" | "paused"

export const COUPON_STATUS_LABELS: Record<CouponStatus, string> = {
  active: "Activo",
  scheduled: "Programado",
  expired: "Vencido",
  exhausted: "Agotado",
  paused: "Pausado",
}

type CouponStatusInput = {
  type?: "PERCENTAGE" | "FIXED"
  isActive: boolean
  maxRedemptions: number | null
  redeemedCount: number
  startsAt: Date | string | null
  endsAt: Date | string | null
}

export function getCouponStatus(coupon: CouponStatusInput, now = new Date()): CouponStatus {
  if (!coupon.isActive) return "paused"
  if (coupon.maxRedemptions !== null && coupon.redeemedCount >= coupon.maxRedemptions) return "exhausted"
  if (coupon.startsAt && new Date(coupon.startsAt) > now) return "scheduled"
  if (coupon.endsAt && new Date(coupon.endsAt) <= now) return "expired"
  return "active"
}

export function formatCouponValue(type: "PERCENTAGE" | "FIXED", value: number) {
  return type === "PERCENTAGE" ? `${value}% de descuento` : `${formatPrice(value)} de descuento`
}

export function formatCouponUsage(redeemedCount: number, maxRedemptions: number | null) {
  return maxRedemptions === null
    ? plural(redeemedCount, "uso", "usos")
    : `${redeemedCount.toLocaleString("es-MX")} de ${maxRedemptions.toLocaleString("es-MX")} usos`
}

export function validateCouponWindow(startsAt: Date | string | null, endsAt: Date | string | null) {
  if (startsAt && endsAt && new Date(endsAt) <= new Date(startsAt)) {
    return "La fecha de fin debe ser posterior a la de inicio"
  }
  return null
}
