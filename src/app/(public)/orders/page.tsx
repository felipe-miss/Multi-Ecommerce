import type { Metadata } from "next"
import Link from "next/link"
import Image from "next/image"
import { CheckCircle2, Package } from "lucide-react"
import { auth } from "@/lib/auth"
import { db } from "@/lib/db"
import { isPlatformAdminSession } from "@/lib/admin-permissions"
import { verifyOrderAccessToken } from "@/lib/order-access"
import { formatPrice } from "@/lib/utils"
import { OrderStatusBadge } from "@/components/shared/order-status-badge"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { DEFAULT_PRODUCT_IMAGE } from "@/lib/placeholders"
import { PAYMENT_METHOD_LABELS } from "@/lib/payment-methods"
import { formatVariantSelection } from "@/lib/product-variants"
import { buildTransferReference } from "@/lib/transfer-details"
import { OrderHashRedirect } from "@/components/orders/order-hash-redirect"
import { PickupInfo } from "@/components/orders/pickup-info"
import { DELIVERY_STATUS_LABELS, formatDeliveryMethodLabel, buildGoogleMapsSearchUrl } from "@/lib/delivery"

export const metadata: Metadata = {
  title: "Detalle del pedido",
  robots: {
    index: false,
    follow: false,
  },
}

type SearchParams = { id?: string; t?: string }

const PAYMENT_STATUS_COPY: Record<string, string> = {
  PENDING: "Pago pendiente",
  SUCCEEDED: "Pago recibido",
  FAILED: "El pago no se completó",
  REFUNDED: "Pago reembolsado",
}

function normalizeOrderLookupId(value: string) {
  return value.trim().replace(/^#/, "")
}

// Same response for "does not exist" and "not yours", so order ids cannot be probed.
function OrderLookupHelp({ denied }: { denied?: boolean }) {
  return (
    <div className="container mx-auto px-4 py-16 max-w-2xl">
      <OrderHashRedirect />
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CheckCircle2 className="h-5 w-5 text-primary" />
            Consulta tu pedido
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">
            {denied
              ? "No pudimos abrir este pedido con este enlace. Usa el enlace completo de tu correo de confirmación o inicia sesión con la cuenta con la que compraste."
              : "Abre el enlace que recibiste por correo para ver el estado y detalle de tu pedido."}
          </p>
          <div className="flex flex-wrap gap-3">
            {denied && (
              <Button asChild variant="outline">
                <Link href="/login?callbackUrl=/account/orders">Iniciar sesión</Link>
              </Button>
            )}
            <Button asChild>
              <Link href="/search">Seguir comprando</Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

async function canViewOrder(order: { id: string; storeId: string; customerId: string | null }, token: string | undefined) {
  if (verifyOrderAccessToken(order.id, token)) return true
  const session = await auth()
  const userId = session?.user?.id
  if (!userId) return false
  if (order.customerId === userId || isPlatformAdminSession(session)) return true
  const member = await db.storeMember.findFirst({ where: { storeId: order.storeId, userId }, select: { id: true } })
  return Boolean(member)
}

export default async function PublicOrderPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>
}) {
  const { id, t: token } = await searchParams
  const lookupId = id ? normalizeOrderLookupId(id) : ""

  if (!lookupId) return <OrderLookupHelp />

  const order = await db.order.findFirst({
    where: { id: lookupId, deletedAt: null },
    include: {
      store: {
        select: {
          name: true,
          slug: true,
          address: true,
          openingHours: true,
          phone: true,
          transferAccountName: true,
          transferAccountNumber: true,
          transferBank: true,
          transferReferencePrefix: true,
          transferReferenceExtra: true,
        },
      },
      customer: { select: { name: true, email: true, phone: true } },
      items: {
        include: { product: { select: { name: true, images: true, slug: true } } },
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
          status: true,
          method: true,
          formattedAddress: true,
          lat: true,
          lng: true,
          notes: true,
          driver: {
            select: {
              name: true,
              status: true,
            },
          },
        },
      },
    },
  })

  if (!order || !(await canViewOrder(order, token))) return <OrderLookupHelp denied />

  const customerInfo = order.customerInfo as {
    fullName?: string
    name?: string
    address?: string
    city?: string
    phone?: string
    notes?: string
  }
  const paymentLabel = PAYMENT_METHOD_LABELS[order.paymentMethod as keyof typeof PAYMENT_METHOD_LABELS] ?? order.paymentMethod
  const transferReference = buildTransferReference(order.store.transferReferencePrefix, order.store.transferReferenceExtra)
  const mapsUrl = order.delivery
    ? buildGoogleMapsSearchUrl({
        formattedAddress: order.delivery.formattedAddress,
        lat: order.delivery.lat,
        lng: order.delivery.lng,
      })
    : null

  return (
    <div className="container mx-auto px-4 py-10 max-w-4xl">
      <div className="mb-6 flex items-center gap-3">
        <div className="h-12 w-12 rounded-2xl bg-primary/10 flex items-center justify-center">
          <Package className="h-6 w-6 text-primary" />
        </div>
        <div>
          <h1 className="text-2xl font-bold">Pedido #{order.id.slice(-8).toUpperCase()}</h1>
          <p className="text-sm text-muted-foreground">{order.store.name}</p>
        </div>
      </div>

      <div className="mb-6 flex flex-wrap items-center gap-2">
        <OrderStatusBadge status={order.status} />
        <Badge variant="outline">{paymentLabel}</Badge>
        {order.transferCode && <Badge variant="secondary">Código {order.transferCode}</Badge>}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4" />
                Estado del pedido
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="text-sm text-muted-foreground">
                {order.status === "PENDING_PAYMENT" && "Tu pedido está pendiente de pago."}
                {order.status === "AWAITING_CONFIRMATION" && "Tu pedido espera confirmación del vendedor."}
                {order.status === "PENDING" && "Tu pedido fue registrado."}
                {order.status === "PAID" && "Tu pago fue confirmado."}
                {order.status === "PROCESSING" && "Tu pedido está siendo preparado."}
                {order.status === "SHIPPED" && "Tu pedido ya fue enviado."}
                {order.status === "DELIVERED" && "Tu pedido fue entregado."}
                {order.status === "CANCELLED" && "Tu pedido fue cancelado."}
                {order.status === "REFUNDED" && "Tu pago fue reembolsado."}
              </p>
              {order.paidAt && <p className="text-xs text-muted-foreground">Pagado el {new Date(order.paidAt).toLocaleString("es-MX")}</p>}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Productos</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <div className="divide-y">
                {order.items.map((item) => {
                  const snapshot = item.productSnapshot as { selectedOptions?: Array<{ name: string; value: string }> }
                  return (
                    <div key={item.id} className="flex items-center gap-3 px-6 py-4">
                      <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-muted">
                        <Image
                          src={item.product.images[0] || DEFAULT_PRODUCT_IMAGE}
                          alt={item.product.images[0] ? item.product.name : `Imagen generica de ${item.product.name}`}
                          fill
                          className="object-cover"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium">{item.product.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {item.quantity} x {formatPrice(item.unitPrice)}
                        </p>
                        {snapshot.selectedOptions?.length ? (
                          <p className="text-xs text-muted-foreground">{formatVariantSelection(snapshot.selectedOptions)}</p>
                        ) : null}
                      </div>
                      <p className="shrink-0 font-medium tabular-nums">{formatPrice(item.total)}</p>
                    </div>
                  )
                })}
              </div>
              <div className="border-t px-6 py-4 space-y-1.5 text-sm">
                <div className="flex justify-between text-muted-foreground">
                  <span>Subtotal</span>
                  <span>{formatPrice(order.subtotal)}</span>
                </div>
                {order.discountAmount > 0 && (
                  <div className="flex justify-between text-muted-foreground">
                    <span>Descuento</span>
                    <span>- {formatPrice(order.discountAmount)}</span>
                  </div>
                )}
                {order.shippingFee > 0 && (
                  <div className="flex justify-between text-muted-foreground">
                    <span>Envío</span>
                    <span>{formatPrice(order.shippingFee)}</span>
                  </div>
                )}
                <div className="flex justify-between font-semibold text-base pt-1 border-t">
                  <span>Total</span>
                  <span>{formatPrice(order.total)}</span>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Pedido</CardTitle>
            </CardHeader>
            <CardContent className="space-y-1 text-sm text-muted-foreground">
              <p className="font-mono text-foreground">#{order.id}</p>
              <p>Creado: {new Date(order.createdAt).toLocaleString("es-MX")}</p>
              {order.paidAt && <p>Pagado: {new Date(order.paidAt).toLocaleString("es-MX")}</p>}
              {order.couponCode && <p>Cupón: {order.couponCode}</p>}
              {order.coupon && <p>Promoción: {order.coupon.name}</p>}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Contacto</CardTitle>
            </CardHeader>
          <CardContent className="space-y-1 text-sm">
              <p className="font-medium">{order.customer?.name ?? customerInfo.fullName ?? customerInfo.name ?? "Sin nombre"}</p>
              <p className="text-muted-foreground">{order.customer?.email ?? order.customerEmail}</p>
              {(order.customer?.phone ?? customerInfo.phone) && <p className="text-muted-foreground">{order.customer?.phone ?? customerInfo.phone}</p>}
              {customerInfo.address && <p className="text-muted-foreground">{customerInfo.address}</p>}
              {customerInfo.city && <p className="text-muted-foreground">{customerInfo.city}</p>}
              {customerInfo.notes && <p className="text-muted-foreground">{customerInfo.notes}</p>}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Pago</CardTitle>
            </CardHeader>
            <CardContent className="space-y-1 text-sm">
              <p className="text-muted-foreground">{paymentLabel}</p>
              {order.payment?.status && PAYMENT_STATUS_COPY[order.payment.status] && <p className="text-muted-foreground">{PAYMENT_STATUS_COPY[order.payment.status]}</p>}
              {order.transferCode && <p className="font-mono text-xs text-muted-foreground">Código: {order.transferCode}</p>}
            </CardContent>
          </Card>

          {order.delivery?.method === "PICKUP" && (
            <PickupInfo
              storeName={order.store.name}
              address={order.store.address}
              openingHours={order.store.openingHours}
              phone={order.store.phone}
            />
          )}

          {order.delivery && order.delivery.method !== "PICKUP" && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Entrega</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <div className="flex flex-wrap gap-2">
                  <Badge variant="outline">
                    {DELIVERY_STATUS_LABELS[order.delivery.status as keyof typeof DELIVERY_STATUS_LABELS] ?? order.delivery.status}
                  </Badge>
                  <Badge variant="secondary">{formatDeliveryMethodLabel(order.delivery.method)}</Badge>
                </div>
                <div className="space-y-1">
                  {order.delivery.formattedAddress ? (
                    <p className="text-muted-foreground">{order.delivery.formattedAddress}</p>
                  ) : (
                    <p className="text-muted-foreground">Sin dirección registrada</p>
                  )}
                  {order.delivery.lat !== null && order.delivery.lng !== null && (
                    <p className="font-mono text-xs text-muted-foreground">
                      {order.delivery.lat.toFixed(6)}, {order.delivery.lng.toFixed(6)}
                    </p>
                  )}
                </div>
                {mapsUrl && (
                  <Button asChild variant="outline" size="sm" className="w-fit">
                    <a href={mapsUrl} target="_blank" rel="noreferrer">
                      Abrir en Google Maps
                    </a>
                  </Button>
                )}
                {order.delivery.notes && (
                  <div className="rounded-lg border bg-muted/40 p-3 space-y-1">
                    <p className="text-xs font-medium text-foreground">Contexto adicional</p>
                    <p className="text-xs text-muted-foreground">{order.delivery.notes}</p>
                  </div>
                )}
                {order.delivery.driver && <p className="text-muted-foreground">Repartidor: {order.delivery.driver.name}</p>}
              </CardContent>
            </Card>
          )}

          {order.paymentMethod === "TRANSFER" && (order.store.transferAccountName ||order.store.transferAccountNumber || order.store.transferBank || transferReference) && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Transferencia</CardTitle>
              </CardHeader>
              <CardContent className="space-y-1 text-sm text-muted-foreground">
                {order.store.transferAccountName && <p>Titular: {order.store.transferAccountName}</p>}
                {order.store.transferBank && <p>Banco: {order.store.transferBank}</p>}
                {order.store.transferAccountNumber && <p>Cuenta: {order.store.transferAccountNumber}</p>}
                {transferReference && <p>Referencia: {transferReference}</p>}
              </CardContent>
            </Card>
          )}

          <Button asChild className="w-full">
            <Link href={`/${order.store.slug}`}>Ver tienda</Link>
          </Button>
        </div>
      </div>
    </div>
  )
}
