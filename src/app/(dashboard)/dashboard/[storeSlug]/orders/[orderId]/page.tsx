import { redirect, notFound } from "next/navigation"
import Link from "next/link"
import Image from "next/image"
import { ChevronLeft, Package } from "lucide-react"
import { auth } from "@/lib/auth"
import { db } from "@/lib/db"
import { getEffectivePlan } from "@/lib/plan-limits"
import { formatPrice } from "@/lib/utils"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Separator } from "@/components/ui/separator"
import { OrderStatusUpdater } from "@/components/dashboard/order-status-updater"
import { OrderStatusBadge } from "@/components/shared/order-status-badge"
import { RefundButton } from "@/components/dashboard/refund-button"
import { DEFAULT_PRODUCT_IMAGE } from "@/lib/placeholders"
import { PAYMENT_METHOD_LABELS } from "@/lib/payment-methods"
import { buildTransferReference } from "@/lib/transfer-details"
import { formatVariantSelection } from "@/lib/product-variants"
import { DELIVERY_STATUS_LABELS, formatDeliveryMethodLabel, buildGoogleMapsSearchUrl } from "@/lib/delivery"
import { getOrderContact, getSellerNextStep, buildSellerWhatsAppUrl } from "@/lib/seller-orders"
import { buildPackingList } from "@/lib/seller-order-detail"
import { formatMxPhone, normalizeMxPhone } from "@/lib/phone"
import { PrintOrderButton } from "@/components/dashboard/print-order-button"

export default async function OrderDetailPage({
  params,
}: {
  params: Promise<{ storeSlug: string; orderId: string }>
}) {
  const { storeSlug, orderId } = await params
  const session = await auth()
  if (!session?.user) redirect("/login")

  const store = await db.store.findUnique({ where: { slug: storeSlug }, select: { id: true } })
  if (!store) redirect("/dashboard")
  if (!await getEffectivePlan(store.id)) redirect(`/dashboard/${storeSlug}/planes?billing=required`)

  const order = await db.order.findFirst({
    where: { id: orderId, storeId: store.id, deletedAt: null },
    include: {
      customer: { select: { name: true, email: true, phone: true } },
      items: {
        include: { product: { select: { name: true, images: true, slug: true } } },
      },
      payment: { select: { status: true, stripePaymentIntentId: true } },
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
          transferAccountName: true,
          transferAccountNumber: true,
          transferBank: true,
          transferReferencePrefix: true,
          transferReferenceExtra: true,
        },
      },
    },
  })

  if (!order) notFound()

  const contact = getOrderContact({
    customer: order.customer,
    customerEmail: order.customerEmail,
    customerInfo: order.customerInfo,
  })
  const rawCity = (order.customerInfo as { city?: unknown } | null)?.city
  const customerCity = typeof rawCity === "string" && rawCity.trim() ? rawCity.trim() : null
  const normalizedPhone = normalizeMxPhone(contact.phone)
  const whatsappUrl = normalizedPhone
    ? buildSellerWhatsAppUrl(normalizedPhone, order.id.slice(-8).toUpperCase(), order.store.name)
    : null
  const nextStep = getSellerNextStep(order.status, order.paymentMethod, order.delivery?.method)
  const packingList = buildPackingList(order.items.map((item) => ({
    productName: item.product.name,
    quantity: item.quantity,
    productSnapshot: item.productSnapshot,
  })))
  const orderCode = order.id.slice(-8).toUpperCase()
  const mapsUrl = order.delivery
    ? buildGoogleMapsSearchUrl({
        formattedAddress: order.delivery.formattedAddress,
        lat: order.delivery.lat,
        lng: order.delivery.lng,
      })
    : null

  return (
    <div className="space-y-6">
      <div className="print:hidden">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-3">
          <Link
            href={`/dashboard/${storeSlug}/orders`}
            className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground transition-colors"
          >
            <ChevronLeft className="h-4 w-4" />
            Pedidos
          </Link>
          <div>
            <h1 className="text-xl font-bold font-mono">#{orderCode}</h1>
            <p className="text-xs text-muted-foreground">
              {new Date(order.createdAt).toLocaleString("es-MX", {
                day: "2-digit",
                month: "long",
                year: "numeric",
                hour: "2-digit",
                minute: "2-digit",
              })}
            </p>
          </div>
        </div>
        <OrderStatusUpdater
          key={`${order.id}-${order.status}`}
          storeSlug={storeSlug}
          orderId={order.id}
          currentStatus={order.status}
        />
        <PrintOrderButton />
      </div>

      {nextStep && (
        <Card className="mt-6 border-primary/30 bg-primary/5">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Siguiente paso</CardTitle>
          </CardHeader>
          <CardContent className="text-sm">{nextStep}</CardContent>
        </Card>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Items */}
        <div className="lg:col-span-2 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <Package className="h-4 w-4" />
                Productos ({order.items.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <div className="divide-y">
                {order.items.map((item) => (
                  <div key={item.id} className="flex items-center gap-3 px-6 py-3">
                    <div className="h-12 w-12 rounded-md bg-muted shrink-0 overflow-hidden">
                      <Image
                        src={item.product.images[0] || DEFAULT_PRODUCT_IMAGE}
                        alt={item.product.images[0] ? item.product.name : `Imagen genérica de ${item.product.name}`}
                        width={48}
                        height={48}
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-sm truncate">{item.product.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {item.quantity} × {formatPrice(item.unitPrice)}
                      </p>
                      {(() => {
                        const snapshot = item.productSnapshot as { selectedOptions?: Array<{ name: string; value: string }> }
                        return snapshot.selectedOptions?.length ? (
                          <p className="text-xs text-muted-foreground">
                            {formatVariantSelection(snapshot.selectedOptions)}
                          </p>
                        ) : null
                      })()}
                    </div>
                    <p className="font-medium text-sm tabular-nums shrink-0">
                      {formatPrice(item.total)}
                    </p>
                  </div>
                ))}
              </div>
              <Separator />
              <div className="px-6 py-4 space-y-1.5 text-sm">
                <div className="flex justify-between text-muted-foreground">
                  <span>Subtotal</span>
                  <span>{formatPrice(order.subtotal)}</span>
                </div>
                {order.platformFee > 0 && (
                  <div className="flex justify-between text-muted-foreground">
                    <span>Comisión plataforma</span>
                    <span>{formatPrice(order.platformFee)}</span>
                  </div>
                )}
                {order.discountAmount > 0 && (
                  <div className="flex justify-between text-muted-foreground">
                    <span>Descuento</span>
                    <span>- {formatPrice(order.discountAmount)}</span>
                  </div>
                )}
                <div className="flex justify-between font-semibold text-base pt-1 border-t">
                  <span>Total</span>
                  <span>{formatPrice(order.total)}</span>
                </div>
              </div>
            </CardContent>
            </Card>

          {order.delivery && (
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

          {order.notes && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Notas del cliente</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground">{order.notes}</p>
              </CardContent>
            </Card>
          )}
        </div>

        {/* Sidebar */}
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Estado</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div>
                <OrderStatusBadge status={order.status} />
              </div>
              {order.payment && (
                <div className="text-xs text-muted-foreground">
                  <p>Pago: {order.payment.status}</p>
                  <p>{PAYMENT_METHOD_LABELS[order.paymentMethod as keyof typeof PAYMENT_METHOD_LABELS] ?? order.paymentMethod}</p>
                  {order.payment.stripePaymentIntentId && (
                    <p className="font-mono truncate">{order.payment.stripePaymentIntentId}</p>
                  )}
                  {order.paymentMethod === "TRANSFER" && order.transferCode && (
                    <p className="font-mono truncate">Código: {order.transferCode}</p>
                  )}
                </div>
              )}
              {order.paymentMethod === "STRIPE" && order.payment?.status === "SUCCEEDED" && (
                <RefundButton storeSlug={storeSlug} orderId={order.id} />
              )}
              {order.paymentMethod === "TRANSFER" && (
                <div className="rounded-lg border bg-muted/40 p-3 text-xs text-muted-foreground space-y-1">
                  {order.store.transferAccountName && <p><span className="text-foreground">Titular:</span> {order.store.transferAccountName}</p>}
                  {order.store.transferBank && <p><span className="text-foreground">Banco:</span> {order.store.transferBank}</p>}
                  {order.store.transferAccountNumber && <p><span className="text-foreground">Cuenta:</span> {order.store.transferAccountNumber}</p>}
                  {buildTransferReference(order.store.transferReferencePrefix, order.store.transferReferenceExtra) && (
                    <p><span className="text-foreground">Referencia:</span> {buildTransferReference(order.store.transferReferencePrefix, order.store.transferReferenceExtra)}</p>
                  )}
                </div>
              )}
              {order.paidAt && (
                <p className="text-xs text-muted-foreground">
                  Pagado el{" "}
                  {new Date(order.paidAt).toLocaleDateString("es-MX", {
                    day: "2-digit",
                    month: "long",
                    year: "numeric",
                  })}
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Cliente</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <p className="font-medium">{contact.name ?? "Sin nombre"}</p>
              {customerCity && <p className="text-muted-foreground">{customerCity}</p>}
              {normalizedPhone && (
                <a className="block text-muted-foreground underline underline-offset-2" href={`tel:${normalizedPhone}`}>
                  {formatMxPhone(normalizedPhone)}
                </a>
              )}
              {contact.email && (
                <a className="block break-words text-muted-foreground underline underline-offset-2" href={`mailto:${contact.email}`}>
                  {contact.email}
                </a>
              )}
              {whatsappUrl && (
                <Button asChild variant="outline" size="sm" className="min-h-11 w-full">
                  <a href={whatsappUrl} target="_blank" rel="noopener noreferrer">Escribir por WhatsApp</a>
                </Button>
              )}
            </CardContent>
          </Card>

        </div>
      </div>
      </div>

      <section className="hidden print:block space-y-5 text-black">
        <h1 className="text-2xl font-bold">Hoja de pedido #{orderCode}</h1>
        <p>{new Date(order.createdAt).toLocaleString("es-MX", { dateStyle: "long", timeStyle: "short" })}</p>
        <div className="space-y-1">
          <h2 className="font-semibold">Comprador</h2>
          <p>{contact.name ?? "Sin nombre"}</p>
          {customerCity && <p>Ciudad: {customerCity}</p>}
          {normalizedPhone && <p>Teléfono: {formatMxPhone(normalizedPhone)}</p>}
        </div>
        <div className="space-y-1">
          <h2 className="font-semibold">Entrega</h2>
          <p>{order.delivery ? formatDeliveryMethodLabel(order.delivery.method) : "Sin método registrado"}</p>
          {order.delivery?.method === "LOCAL_DELIVERY" && order.delivery.formattedAddress && (
            <p>Dirección: {order.delivery.formattedAddress}</p>
          )}
        </div>
        <div className="space-y-2">
          <h2 className="font-semibold">Lista de empaque</h2>
          <ul className="list-disc pl-5">
            {packingList.map((item) => (
              <li key={`${item.name}-${item.variant ?? "sin-variante"}`}>
                {item.quantity} × {item.name}{item.variant ? ` — ${item.variant}` : ""}
              </li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  )
}
