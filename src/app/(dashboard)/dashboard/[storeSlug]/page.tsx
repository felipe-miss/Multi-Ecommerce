import Link from "next/link"
import { redirect } from "next/navigation"
import { auth } from "@/lib/auth"
import { db } from "@/lib/db"
import { getEffectivePlan } from "@/lib/plan-limits"
import { formatPrice } from "@/lib/utils"
import { getOrderContact } from "@/lib/seller-orders"
import { getStoreReadiness } from "@/lib/store-readiness"
import { StoreReadinessCard } from "@/components/dashboard/store-readiness-card"
import { Package, ShoppingBag, DollarSign, TrendingUp, ShieldAlert, ArrowRight } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { OrderStatusBadge } from "@/components/shared/order-status-badge"

async function getStoreMetrics(storeId: string) {
  const now = new Date()
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1)

  const [
    totalProducts,
    activeProducts,
    totalOrders,
    ordersThisMonth,
    revenueResult,
    revenueThisMonth,
    paidOrderCount,
    recentOrders,
  ] = await Promise.all([
    db.product.count({ where: { storeId, deletedAt: null } }),
    db.product.count({ where: { storeId, status: "ACTIVE", deletedAt: null } }),
    db.order.count({ where: { storeId, deletedAt: null } }),
    db.order.count({ where: { storeId, deletedAt: null, createdAt: { gte: startOfMonth } } }),
    db.order.aggregate({
      where: { storeId, deletedAt: null, status: { in: ["PAID", "PROCESSING", "SHIPPED", "DELIVERED"] } },
      _sum: { total: true },
    }),
    db.order.aggregate({
      where: {
        storeId,
        deletedAt: null,
        status: { in: ["PAID", "PROCESSING", "SHIPPED", "DELIVERED"] },
        createdAt: { gte: startOfMonth },
      },
      _sum: { total: true },
    }),
    db.order.count({
      where: { storeId, deletedAt: null, status: { in: ["PAID", "PROCESSING", "SHIPPED", "DELIVERED"] } },
    }),
    db.order.findMany({
      where: { storeId, deletedAt: null },
      include: {
        customer: { select: { name: true, email: true } },
        items: { select: { quantity: true, unitPrice: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 5,
    }),
  ])

  return {
    totalProducts,
    activeProducts,
    totalOrders,
    ordersThisMonth,
    totalRevenue: revenueResult._sum.total ?? 0,
    revenueThisMonth: revenueThisMonth._sum.total ?? 0,
    paidOrderCount,
    recentOrders,
  }
}


export default async function StoreDashboardPage({
  params,
}: {
  params: Promise<{ storeSlug: string }>
}) {
  const { storeSlug } = await params
  const session = await auth()
  if (!session?.user) redirect("/login")

  const store = await db.store.findUnique({
    where: { slug: storeSlug },
    select: {
      id: true,
      name: true,
      slug: true,
      isVerified: true,
      address: true,
      phone: true,
      openingHours: true,
      stripeOnboarded: true,
      stripePaymentsEnabled: true,
      cashOnDeliveryEnabled: true,
      transferEnabled: true,
      transferAccountName: true,
      transferAccountNumber: true,
      transferBank: true,
      logoUrl: true,
      description: true,
      products: { where: { deletedAt: null }, select: { status: true, images: true } },
    },
  })
  if (!store) redirect("/dashboard")
  if (!await getEffectivePlan(store.id)) redirect(`/dashboard/${storeSlug}/planes?billing=required`)

  const metrics = await getStoreMetrics(store.id)
  const readiness = getStoreReadiness(store)

  return (
    <div className="space-y-6">
      {!store.isVerified && (
        <Card className="border-amber-200 bg-amber-50 dark:bg-amber-950/20">
          <CardContent className="flex flex-col gap-4 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <ShieldAlert className="mt-0.5 h-5 w-5 text-amber-600" />
              <div>
                <p className="font-semibold">Verifica tu cuenta</p>
                <p className="text-sm text-muted-foreground">
                  Completa la verificación para habilitar tu tienda públicamente.
                </p>
              </div>
            </div>
            <Button asChild>
              <Link href={`/dashboard/${storeSlug}/settings#verificacion`}>
                Ir a verificación
                <ArrowRight className="ml-2 h-4 w-4" />
              </Link>
            </Button>
          </CardContent>
        </Card>
      )}

      <div>
        <h1 className="text-2xl font-bold">{store.name}</h1>
        <p className="text-sm text-muted-foreground">Panel de control</p>
      </div>

      <StoreReadinessCard readiness={readiness} storeSlug={storeSlug} />

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Ingresos totales
            </CardTitle>
            <DollarSign className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{formatPrice(metrics.totalRevenue)}</p>
            <p className="text-xs text-muted-foreground mt-1">
              {formatPrice(metrics.revenueThisMonth)} este mes
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Pedidos</CardTitle>
            <ShoppingBag className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{metrics.totalOrders}</p>
            <p className="text-xs text-muted-foreground mt-1">
              {metrics.ordersThisMonth} este mes
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Productos</CardTitle>
            <Package className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{metrics.totalProducts}</p>
            <p className="text-xs text-muted-foreground mt-1">
              {metrics.activeProducts} activos
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Ticket promedio
            </CardTitle>
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">
              {metrics.paidOrderCount > 0
                ? formatPrice(metrics.totalRevenue / metrics.paidOrderCount)
                : formatPrice(0)}
            </p>
            <p className="text-xs text-muted-foreground mt-1">por pedido pagado</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Pedidos recientes</CardTitle>
        </CardHeader>
        <CardContent>
          {metrics.recentOrders.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-8">
              Aún no hay pedidos
            </p>
          ) : (
            <div className="space-y-3">
              {metrics.recentOrders.map((order) => (
                <Link
                  href={`/dashboard/${storeSlug}/orders/${order.id}`}
                  key={order.id}
                  className="flex min-h-11 items-center justify-between gap-3 border-b py-2 last:border-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">
                      {getOrderContact(order).name ?? getOrderContact(order).email ?? "Cliente"}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {order.items.length} producto{order.items.length !== 1 ? "s" : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <OrderStatusBadge status={order.status} />
                    <span className="text-sm font-semibold">{formatPrice(order.total)}</span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
