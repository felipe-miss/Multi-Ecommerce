import { redirect } from "next/navigation"
import Link from "next/link"
import { MessageCircle } from "lucide-react"
import { OrderStatusUpdater } from "@/components/dashboard/order-status-updater"
import { auth } from "@/lib/auth"
import { db } from "@/lib/db"
import { getEffectivePlan } from "@/lib/plan-limits"
import { formatPrice } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { ORDER_STATUS_LABELS } from "@/components/shared/order-status-badge"
import { type OrderStatus } from "@/lib/order-status"
import { OrderDetailsSheetButton, type OrderDetailsSheetOrder } from "@/components/orders/order-details-sheet-client"
import { clampPage, firstParam, getPageWindow, parsePageParam } from "@/lib/pagination"
import { getBuyerOrderSummary } from "@/lib/buyer-order-summary"
import { buildSellerWhatsAppUrl, getOrderContact, getSellerNextStep } from "@/lib/seller-orders"
import { plural } from "@/lib/plural"

const ALL_STATUSES = Object.keys(ORDER_STATUS_LABELS) as OrderStatus[]

type Params = { storeSlug: string }
type SearchParams = { status?: string | string[]; page?: string | string[] }

function WhatsAppLink({ href, name, compact = false }: { href: string; name: string; compact?: boolean }) {
  return (
    <Button asChild variant="outline" size={compact ? "icon" : "sm"} className={compact ? "h-11 w-11" : "min-h-11"}>
      <a href={href} target="_blank" rel="noopener noreferrer" title={compact ? "WhatsApp" : undefined} aria-label={`Escribir por WhatsApp a ${name}`}>
        <MessageCircle className={compact ? "h-4 w-4" : "mr-1 h-4 w-4"} aria-hidden="true" />
        {!compact && "WhatsApp"}
      </a>
    </Button>
  )
}

export default async function OrdersPage({
  params,
  searchParams,
}: {
  params: Promise<Params>
  searchParams: Promise<SearchParams>
}) {
  const { storeSlug } = await params
  const { status: statusParam, page: pageParam } = await searchParams
  const session = await auth()
  if (!session?.user) redirect("/login")

  const store = await db.store.findUnique({ where: { slug: storeSlug }, select: { id: true } })
  if (!store) redirect("/dashboard")
  if (!await getEffectivePlan(store.id)) redirect(`/dashboard/${storeSlug}/planes?billing=required`)

  const take = 20
  const status = firstParam(statusParam)
  const requestedPage = parsePageParam(firstParam(pageParam))

  const statusFilter = status && ALL_STATUSES.includes(status as OrderStatus)
    ? (status as OrderStatus)
    : undefined

  const attentionStatuses: OrderStatus[] = ["AWAITING_CONFIRMATION", "PENDING_PAYMENT", "PAID", "PROCESSING"]
  const baseWhere = { storeId: store.id, deletedAt: null }
  const where = status === "attention"
    ? { ...baseWhere, status: { in: attentionStatuses } }
    : { ...baseWhere, ...(statusFilter ? { status: statusFilter } : {}) }

  const [total, allTotal, statusCounts, drivers] = await Promise.all([
    db.order.count({ where }),
    db.order.count({ where: baseWhere }),
    db.order.groupBy({ where: baseWhere, by: ["status"], _count: { _all: true } }),
    db.driver.findMany({
      where: { OR: [{ storeId: store.id }, { storeId: null }] },
      select: { id: true, name: true, phone: true, plate: true, licenseNumber: true, status: true },
      orderBy: { name: "asc" },
    }),
  ])

  const pages = Math.ceil(total / take)
  const currentPage = clampPage(requestedPage, pages)
  const skip = (currentPage - 1) * take
  const orders = await db.order.findMany({
      where,
      include: {
        customer: { select: { name: true, email: true, phone: true } },
        items: {
          select: {
            id: true,
            quantity: true,
            unitPrice: true,
            total: true,
            productSnapshot: true,
            product: { select: { name: true, images: true, slug: true } },
          },
        },
        payment: { select: { status: true, stripePaymentIntentId: true, stripeRefundId: true } },
        coupon: {
          select: {
            code: true,
            name: true,
            type: true,
            value: true,
          },
        },
        delivery: {
          select: {
            id: true,
            driverId: true,
            status: true,
            method: true,
            formattedAddress: true,
            lat: true,
            lng: true,
            notes: true,
            driver: {
              select: {
                id: true,
                name: true,
                phone: true,
                plate: true,
                licenseNumber: true,
                status: true,
              },
            },
          },
        },
        store: {
          select: {
            name: true,
            slug: true,
            transferAccountName: true,
            transferAccountNumber: true,
            transferBank: true,
            transferReferencePrefix: true,
            transferReferenceExtra: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take,
      skip,
  })

  const orderDetails = (order: Awaited<typeof orders>[number]): OrderDetailsSheetOrder => ({
    id: order.id,
    status: order.status,
    paymentMethod: order.paymentMethod,
    subtotal: order.subtotal,
    platformFee: order.platformFee,
    discountAmount: order.discountAmount,
    total: order.total,
    couponCode: order.couponCode,
    coupon: order.coupon
      ? {
          code: order.coupon.code,
          name: order.coupon.name,
          type: order.coupon.type,
          value: order.coupon.value,
        }
      : null,
    notes: order.notes,
    transferCode: order.transferCode,
    createdAtLabel: new Date(order.createdAt).toLocaleString("es-MX", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }),
    paidAtLabel: order.paidAt
      ? new Date(order.paidAt).toLocaleDateString("es-MX", {
          day: "2-digit",
          month: "short",
          year: "numeric",
        })
      : null,
    store: order.store,
    customer: order.customer ? order.customer : null,
    customerEmail: order.customerEmail,
    customerInfo: order.customerInfo as OrderDetailsSheetOrder["customerInfo"],
    payment: order.payment,
    delivery: order.delivery,
    items: order.items,
  })

  const countByStatus = new Map(statusCounts.map((item) => [item.status as OrderStatus, item._count._all]))
  const attentionCount = attentionStatuses.reduce((sum, item) => sum + (countByStatus.get(item) ?? 0), 0)

  const rows = orders.map((order) => {
    const code = order.id.slice(-8).toUpperCase()
    const contact = getOrderContact(order)
    const summary = getBuyerOrderSummary({
      status: order.status,
      paymentMethod: order.paymentMethod,
      deliveryMethod: order.delivery?.method,
      items: order.items.map((item) => ({ quantity: item.quantity, productName: item.product.name, productSnapshot: item.productSnapshot })),
      itemCount: order.items.length,
    })
    return {
      order,
      code,
      contact,
      name: contact.name ?? contact.email ?? "Cliente",
      dateLabel: new Date(order.createdAt).toLocaleDateString("es-MX", { day: "2-digit", month: "short", year: "numeric" }),
      itemsLabel: summary.firstProductName
        ? `${summary.firstProductName} ×${summary.firstProductQuantity}${summary.additionalProductCount > 0 ? ` y ${summary.additionalProductCount} más` : ""}`
        : "Sin productos",
      nextStep: getSellerNextStep(order.status, order.paymentMethod, order.delivery?.method),
      whatsappUrl: buildSellerWhatsAppUrl(contact.phone, code, order.store.name),
    }
  })

  function buildUrl(overrides: Record<string, string | undefined>) {
    const p = new URLSearchParams()
    const merged = { status, page: currentPage > 1 ? String(currentPage) : undefined, ...overrides }
    if (merged.status) p.set("status", merged.status)
    if (merged.page && merged.page !== "1") p.set("page", merged.page)
    const qs = p.toString()
    return `/dashboard/${storeSlug}/orders${qs ? `?${qs}` : ""}`
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Pedidos</h1>
        <p className="text-sm text-muted-foreground">{plural(total, "pedido")}{status === "attention" ? " por atender" : statusFilter ? "" : " en total"}</p>
      </div>

      {/* Status filter */}
      <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-none">
        <Button asChild variant={!statusFilter && status !== "attention" ? "default" : "outline"} size="sm" className="rounded-full shrink-0">
          <Link href={buildUrl({ status: undefined, page: undefined })}>Todos ({allTotal})</Link>
        </Button>
        <Button asChild variant={status === "attention" ? "default" : "outline"} size="sm" className="rounded-full shrink-0">
          <Link href={buildUrl({ status: "attention", page: undefined })}>Por atender ({attentionCount})</Link>
        </Button>
        {ALL_STATUSES.filter((s) => countByStatus.has(s) || statusFilter === s).map((s) => (
          <Button key={s} asChild variant={statusFilter === s ? "default" : "outline"} size="sm" className="rounded-full shrink-0">
            <Link href={buildUrl({ status: s, page: undefined })}>{ORDER_STATUS_LABELS[s]} ({countByStatus.get(s) ?? 0})</Link>
          </Button>
        ))}
      </div>

      {/* Table */}
      {orders.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-center text-muted-foreground border rounded-lg">
          <p className="font-medium">{status === "attention" ? "Estás al día. No hay pedidos por atender." : `No hay pedidos${statusFilter ? ` con estado "${ORDER_STATUS_LABELS[statusFilter]}"` : ""}`}</p>
        </div>
      ) : (
        <>
          <div className="grid gap-3 md:grid-cols-2 xl:hidden">
            {rows.map(({ order, code, name, dateLabel, itemsLabel, nextStep, whatsappUrl }) => (
              <article key={order.id} className="min-w-0 space-y-3 rounded-lg border p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs text-muted-foreground"><span className="font-mono">#{code}</span> · {dateLabel}</p>
                    <p className="truncate font-medium">{name}</p>
                  </div>
                  <span className="font-medium tabular-nums">{formatPrice(order.total)}</span>
                </div>
                <p className="break-words text-sm">{itemsLabel}</p>
                {nextStep && (
                  <p className="text-sm text-muted-foreground">
                    <span className="font-medium text-foreground">Siguiente paso:</span> {nextStep}
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  <OrderStatusUpdater key={`${order.id}-${order.status}`} storeSlug={storeSlug} orderId={order.id} currentStatus={order.status} />
                  {whatsappUrl && <WhatsAppLink href={whatsappUrl} name={name} />}
                  <OrderDetailsSheetButton mode="dashboard" storeSlug={storeSlug} order={orderDetails(order)} drivers={drivers} />
                </div>
              </article>
            ))}
          </div>
          <div className="hidden overflow-x-auto rounded-lg border xl:block">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-muted-foreground">
                <tr>
                  <th className="px-3 py-3 text-left font-medium">Pedido</th>
                  <th className="px-3 py-3 text-left font-medium">Cliente</th>
                  <th className="px-3 py-3 text-left font-medium">Artículos</th>
                  <th className="px-3 py-3 text-left font-medium">Siguiente paso</th>
                  <th className="px-3 py-3 text-right font-medium">Total</th>
                  <th className="px-3 py-3 text-left font-medium">Estado</th>
                  <th className="px-3 py-3"><span className="sr-only">Acciones</span></th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {rows.map(({ order, code, contact, name, dateLabel, itemsLabel, nextStep, whatsappUrl }) => (
                  <tr key={order.id} className="transition-colors hover:bg-muted/30">
                    <td className="whitespace-nowrap px-3 py-3 text-xs text-muted-foreground">
                      <div className="font-mono">#{code}</div>
                      <div>{dateLabel}</div>
                    </td>
                    <td className="max-w-52 px-3 py-3">
                      <div className="truncate font-medium leading-tight">{name}</div>
                      {contact.name && contact.email && <div className="truncate text-xs text-muted-foreground">{contact.email}</div>}
                    </td>
                    <td className="max-w-60 px-3 py-3 text-muted-foreground">{itemsLabel}</td>
                    <td className="max-w-52 px-3 py-3 text-muted-foreground">{nextStep ?? "—"}</td>
                    <td className="whitespace-nowrap px-3 py-3 text-right font-medium tabular-nums">{formatPrice(order.total)}</td>
                    <td className="px-3 py-3">
                      <OrderStatusUpdater key={`${order.id}-${order.status}`} storeSlug={storeSlug} orderId={order.id} currentStatus={order.status} />
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex items-center justify-end gap-1">
                        {whatsappUrl && <WhatsAppLink href={whatsappUrl} name={name} compact />}
                        <OrderDetailsSheetButton mode="dashboard" storeSlug={storeSlug} order={orderDetails(order)} drivers={drivers} />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* Pagination */}
      {pages > 1 && (
        <div className="flex flex-wrap justify-center gap-2">
          {getPageWindow(currentPage, pages).map((p, index) => p === "ellipsis" ? <span key={`ellipsis-${index}`} className="flex h-9 w-9 items-center justify-center text-muted-foreground">…</span> : (
            <Button key={p} asChild variant={p === currentPage ? "default" : "outline"} size="sm" className="h-9 w-9 p-0">
              <Link href={buildUrl({ page: p === 1 ? undefined : String(p) })}>{p}</Link>
            </Button>
          ))}
        </div>
      )}
    </div>
  )
}
