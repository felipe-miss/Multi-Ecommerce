import { isStripeTestMode } from "@/lib/stripe-test-mode"
import { confirmTestCheckout } from "@/lib/test-checkout"
import { stripe } from "@/lib/stripe"
import Link from "next/link"
import { CheckCircle2, Clock, SearchX } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { ClearCartOnSuccess } from "@/components/checkout/clear-cart-on-success"
import { db } from "@/lib/db"
import { buildTransferReference } from "@/lib/transfer-details"
import { buildOrderPath, verifyOrderAccessToken } from "@/lib/order-access"
import { createLogger, serializeError } from "@/lib/observability"
import { formatPrice } from "@/lib/utils"
import { PickupInfo } from "@/components/orders/pickup-info"

const logger = createLogger("checkout-success")

export const metadata: import("next").Metadata = {
  title: { absolute: "Confirmación de compra | AionSite Shop" },
}

type SearchParams = {
  payment_method?: string
  order_id?: string
  session_id?: string
  t?: string
}

const orderSelect = {
  id: true,
  storeId: true,
  status: true,
  total: true,
  paymentMethod: true,
  transferCode: true,
  delivery: { select: { method: true } },
  store: {
    select: {
      name: true,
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
} as const

async function retrieveCheckoutSession(sessionId: string) {
  try {
    return await stripe.checkout.sessions.retrieve(sessionId)
  } catch (error) {
    logger.warn("success-session-not-found", { error: serializeError(error) })
    return null
  }
}

function OrderNotFound() {
  // Never confirm or clear the cart without a verified order: refreshes, shared links or typos land here.
  return (
    <div className="container mx-auto max-w-lg px-4 py-20 text-center">
      <div className="mb-6 flex justify-center">
        <div className="flex h-20 w-20 items-center justify-center rounded-full bg-muted">
          <SearchX className="h-10 w-10 text-muted-foreground" />
        </div>
      </div>
      <h1 className="mb-2 text-2xl font-bold">No encontramos tu pedido</h1>
      <p className="mb-8 text-muted-foreground">
        Este enlace no corresponde a un pedido confirmado. Tu carrito sigue guardado. Si ya pagaste, revisa el correo de confirmación o tus pedidos.
      </p>
      <div className="flex flex-col justify-center gap-3 sm:flex-row">
        <Button asChild>
          <Link href="/cart">Ir al carrito</Link>
        </Button>
        <Button variant="outline" asChild>
          <Link href="/account/orders">Mis pedidos</Link>
        </Button>
      </div>
    </div>
  )
}

export default async function CheckoutSuccessPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>
}) {
  const { order_id: orderId, session_id: sessionId, t: token } = await searchParams

  const session = sessionId ? await retrieveCheckoutSession(sessionId) : null
  if (sessionId && !session) return <OrderNotFound />
  if (session && isStripeTestMode()) {
    // The webhook may be confirming the same session; if we lose the race, fall back to
    // the "waiting for confirmation" view (with its retry link) instead of a 500.
    await confirmTestCheckout(session).catch((error) => logger.warn("test-checkout-confirmation-deferred", { error: serializeError(error) }))
  }

  // order_id links are only issued by the checkout API together with a signed token.
  const order = orderId && verifyOrderAccessToken(orderId, token)
    ? await db.order.findUnique({ where: { id: orderId }, select: orderSelect })
    : session
      ? await db.order.findFirst({ where: { stripeSessionId: session.id }, select: orderSelect })
      : null

  if (session && isStripeTestMode() && !order) {
    const draft = await db.testCheckoutDraft.findUnique({ where: { stripeSessionId: session.id }, select: { status: true } })
    if (!draft) return <OrderNotFound />
    return <div className="container mx-auto max-w-xl px-4 py-12"><h1 className="text-2xl font-bold">{draft.status === "REFUNDED" ? "Pago TEST reembolsado" : "Esperando confirmación de pago TEST"}</h1><p className="mt-4">{draft.status === "REFUNDED" ? "La disponibilidad cambió durante el pago. No se creó ningún pedido. El pago de prueba fue reembolsado." : "El pedido se crea únicamente al confirmar el pago. Sin cargos reales."}</p><Button asChild className="mt-6"><Link href={draft.status === "REFUNDED" ? "/cart" : `/checkout/success?session_id=${encodeURIComponent(session.id)}`}>{draft.status === "REFUNDED" ? "Volver al carrito" : "Revisar confirmación"}</Link></Button></div>
  }

  if (!order) return <OrderNotFound />

  const isCashOnDelivery = order.paymentMethod === "CASH_ON_DELIVERY"
  const isTransfer = order.paymentMethod === "TRANSFER"
  const paymentPending = order.paymentMethod === "STRIPE" && order.status === "PENDING"
  const deliveryMethod = order.delivery?.method ?? null
  const transferReference = buildTransferReference(order.store.transferReferencePrefix, order.store.transferReferenceExtra)
  const StatusIcon = paymentPending ? Clock : CheckCircle2

  return (
    <div className="container mx-auto px-4 py-20 max-w-lg text-center">
      <ClearCartOnSuccess storeId={order.storeId} />
      <div className="flex justify-center mb-6">
        <div className="h-20 w-20 rounded-full bg-primary/10 flex items-center justify-center">
          <StatusIcon className="h-10 w-10 text-primary" />
        </div>
      </div>
      <h1 className="text-2xl font-bold mb-2">{paymentPending ? "Estamos confirmando tu pago" : "Pedido confirmado"}</h1>
      <p className="mb-3 font-mono text-sm">Pedido #{order.id.slice(-8).toUpperCase()}</p>
      <p className="text-muted-foreground mb-3">
        {isStripeTestMode() ? "Prueba TEST confirmada. Sin cargos ni correos reales." : <>
          {isCashOnDelivery && "Tu pedido quedó registrado con pago contra entrega. Te enviamos un correo con el resumen."}
          {isTransfer && (order.transferCode
            ? "Tu pedido quedó registrado con pago por transferencia. Te enviamos un correo con el código y las instrucciones."
            : "Tu pedido quedó registrado con pago por transferencia. Te enviamos un correo con las instrucciones.")}
          {!isCashOnDelivery && !isTransfer && (paymentPending
            ? "Stripe aún no confirma el cobro. Te avisaremos por correo en cuanto se acredite."
            : "Tu pago fue procesado con éxito. Recibirás una confirmación por correo electrónico pronto.")}
        </>}
      </p>

      {deliveryMethod === "PICKUP" && (
        <PickupInfo
          storeName={order.store.name}
          address={order.store.address}
          openingHours={order.store.openingHours}
          phone={order.store.phone}
          nextStepMessage="Pregunta a la tienda si tu pedido ya está listo para recoger."
          className="mb-6"
        />
      )}
      {deliveryMethod === "LOCAL_DELIVERY" && (
        <p className="mb-6 text-sm text-muted-foreground">
          Elegiste entrega local. Tu ubicación quedó guardada para que el vendedor pueda preparar la entrega.
        </p>
      )}

      {isTransfer && (
        <Card className="mb-6 text-left">
          <CardContent className="pt-6 space-y-3">
            <div className="flex flex-wrap items-end justify-between gap-3">
              {order.transferCode && (
                <div>
                  <p className="text-xs uppercase tracking-wide text-muted-foreground">Código de transferencia</p>
                  <p className="font-mono text-xl font-semibold">{order.transferCode}</p>
                </div>
              )}
              <div className="text-right">
                <p className="text-xs uppercase tracking-wide text-muted-foreground">Monto a transferir</p>
                <p className="text-xl font-semibold tabular-nums">{formatPrice(order.total)}</p>
              </div>
            </div>
            {(order.store.transferAccountName || order.store.transferAccountNumber || order.store.transferBank || transferReference) && (
              <div className="space-y-1 text-sm text-muted-foreground">
                {order.store.transferAccountName && <p><span className="text-foreground">Titular:</span> {order.store.transferAccountName}</p>}
                {order.store.transferBank && <p><span className="text-foreground">Banco:</span> {order.store.transferBank}</p>}
                {order.store.transferAccountNumber && <p><span className="text-foreground">Cuenta:</span> {order.store.transferAccountNumber}</p>}
                {transferReference && <p><span className="text-foreground">Referencia:</span> {transferReference}</p>}
              </div>
            )}
            <p className="text-xs text-muted-foreground">
              {order.transferCode
                ? "La tienda confirmará tu pedido después de revisar la transferencia. Incluye el código de transferencia como concepto o referencia."
                : "La tienda confirmará tu pedido después de revisar la transferencia."}
            </p>
          </CardContent>
        </Card>
      )}

      <div className="flex flex-col sm:flex-row gap-3 justify-center">
        <Button asChild>
          <Link href={buildOrderPath(order.id)}>Ver mi pedido</Link>
        </Button>
        <Button variant="outline" asChild>
          <Link href="/">Seguir comprando</Link>
        </Button>
      </div>
    </div>
  )
}
