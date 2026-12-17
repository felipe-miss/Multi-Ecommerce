import { redirect } from "next/navigation"
import { format } from "date-fns"
import { es } from "date-fns/locale"
import { auth } from "@/lib/auth"
import { db } from "@/lib/db"
import { getEffectivePlan } from "@/lib/plan-limits"
import { MetricsCharts } from "@/components/dashboard/metrics-charts"
import { ORDER_STATUS_LABELS, ORDER_STATUSES } from "@/lib/order-status"
import { buildDailySeries, compareWithPrevious, mexicoDayKey, PAID_ORDER_STATUSES, startOfMexicoMonth } from "@/lib/store-metrics"

const PAID_STATUSES = { in: [...PAID_ORDER_STATUSES] }
const DAY_MS = 24 * 60 * 60 * 1000

function startOfMexicoDay(now: Date) {
  return new Date(`${mexicoDayKey(now)}T00:00:00-06:00`)
}

export default async function MetricsPage({ params }: { params: Promise<{ storeSlug: string }> }) {
  const { storeSlug } = await params
  const session = await auth()
  if (!session?.user) redirect("/login")

  const store = await db.store.findUnique({ where: { slug: storeSlug }, select: { id: true } })
  if (!store) redirect("/dashboard")
  if (!await getEffectivePlan(store.id)) redirect(`/dashboard/${storeSlug}/planes?billing=required`)

  const now = new Date()
  const currentStart = new Date(startOfMexicoDay(now).getTime() - 29 * DAY_MS)
  const previousStart = new Date(currentStart.getTime() - 30 * DAY_MS)
  const [recentOrders, statusCounts, topItemsRaw, allOrders, thisMonthRevenue] = await Promise.all([
    db.order.findMany({
      where: { storeId: store.id, createdAt: { gte: previousStart }, status: PAID_STATUSES, deletedAt: null },
      select: { createdAt: true, total: true, status: true },
    }),
    db.order.groupBy({ by: ["status"], where: { storeId: store.id, deletedAt: null }, _count: { _all: true } }),
    db.orderItem.groupBy({
      by: ["productId"],
      where: { order: { storeId: store.id, status: PAID_STATUSES, deletedAt: null } },
      _sum: { total: true }, orderBy: { _sum: { total: "desc" } }, take: 5,
    }),
    db.order.aggregate({
      where: { storeId: store.id, status: PAID_STATUSES, deletedAt: null },
      _sum: { total: true }, _count: { _all: true }, _avg: { total: true },
    }),
    db.order.aggregate({
      where: { storeId: store.id, createdAt: { gte: startOfMexicoMonth(now) }, status: PAID_STATUSES, deletedAt: null },
      _sum: { total: true },
    }),
  ])

  const currentOrders = recentOrders.filter((order) => new Date(order.createdAt) >= currentStart)
  const previousOrders = recentOrders.filter((order) => new Date(order.createdAt) < currentStart)
  const revenueByDay = buildDailySeries(currentOrders, now).map((day) => ({
    ...day, date: format(new Date(`${day.date}T12:00:00Z`), "d MMM", { locale: es }),
  }))
  const currentRevenue = currentOrders.reduce((sum, order) => sum + order.total, 0)
  const previousRevenue = previousOrders.reduce((sum, order) => sum + order.total, 0)

  const counts = new Map(statusCounts.map((item) => [item.status, item._count._all]))
  const ordersByStatus = ORDER_STATUSES.map((status) => ({ status, label: ORDER_STATUS_LABELS[status], count: counts.get(status) ?? 0 })).filter((item) => item.count > 0)
  const productIds = topItemsRaw.map((item) => item.productId)
  const products = await db.product.findMany({ where: { id: { in: productIds } }, select: { id: true, name: true } })
  const productMap = new Map(products.map((product) => [product.id, product.name]))
  const topProducts = topItemsRaw.map((item) => ({ name: productMap.get(item.productId) ?? item.productId.slice(-6), revenue: Math.round((item._sum?.total ?? 0) * 100) / 100 }))

  return <MetricsCharts
    storeSlug={storeSlug}
    revenueByDay={revenueByDay}
    ordersByStatus={ordersByStatus}
    topProducts={topProducts}
    summary={{ totalRevenue: allOrders._sum?.total ?? 0, totalOrders: allOrders._count?._all ?? 0, avgTicket: allOrders._avg?.total ?? 0, thisMonthRevenue: thisMonthRevenue._sum?.total ?? 0 }}
    comparison={{ revenueChangePercent: compareWithPrevious(currentRevenue, previousRevenue).changePercent, ordersChangePercent: compareWithPrevious(currentOrders.length, previousOrders.length).changePercent }}
  />
}
