export const PAID_ORDER_STATUSES = ["PAID", "PROCESSING", "SHIPPED", "DELIVERED"] as const

type OrderStatus = string

export type MetricsOrder = {
  createdAt: Date | string
  total: number
  status: OrderStatus
}

export type DailyMetric = {
  date: string
  revenue: number
  orders: number
}

const MEXICO_TIME_ZONE = "America/Mexico_City"
const MEXICO_UTC_OFFSET_HOURS = 6
const DAY_MS = 24 * 60 * 60 * 1000

function isPaidStatus(status: OrderStatus) {
  return (PAID_ORDER_STATUSES as readonly string[]).includes(status)
}

export function mexicoDayKey(date: Date) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: MEXICO_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date)
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value ?? ""
  return `${part("year")}-${part("month")}-${part("day")}`
}

function mexicoDateFromKey(key: string) {
  return new Date(`${key}T00:00:00-${String(MEXICO_UTC_OFFSET_HOURS).padStart(2, "0")}:00`)
}

function addDays(key: string, amount: number) {
  const date = new Date(mexicoDateFromKey(key).getTime() + amount * DAY_MS)
  return mexicoDayKey(date)
}

export function startOfMexicoMonth(now = new Date()) {
  const [year, month] = mexicoDayKey(now).split("-").map(Number)
  return new Date(`${year}-${String(month).padStart(2, "0")}-01T00:00:00-06:00`)
}

export function buildDailySeries(orders: MetricsOrder[], now = new Date(), days = 30): DailyMetric[] {
  const lastDay = mexicoDayKey(now)
  const firstDay = addDays(lastDay, -(days - 1))
  const byDay = new Map<string, DailyMetric>()

  for (let offset = 0; offset < days; offset += 1) {
    const date = addDays(firstDay, offset)
    byDay.set(date, { date, revenue: 0, orders: 0 })
  }

  for (const order of orders) {
    if (!isPaidStatus(order.status)) continue
    const day = byDay.get(mexicoDayKey(new Date(order.createdAt)))
    if (!day) continue
    day.revenue += order.total
    day.orders += 1
  }

  return Array.from(byDay.values()).map((day) => ({
    ...day,
    revenue: Math.round(day.revenue * 100) / 100,
  }))
}

export function compareWithPrevious(current: number, previous: number) {
  return { changePercent: previous === 0 ? null : ((current - previous) / previous) * 100 }
}
