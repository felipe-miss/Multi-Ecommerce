import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { db } from "@/lib/db"
import { stripe } from "@/lib/stripe"
import { completeFullRefund } from "@/lib/payment-lifecycle"
import { refundTransferOptions } from "@/lib/stripe-refund-policy"
import { stripeActionLimited } from "@/lib/stripe-connect"

export async function POST(_req: NextRequest, { params }: RouteContext<"/api/stores/[storeSlug]/orders/[orderId]/refund">) {
  const session = await auth()
  const userId = session?.user?.id
  if (!userId) return NextResponse.json({ message: "No autorizado" }, { status: 401 })
  const limited = stripeActionLimited("refund", userId, 20)
  if (limited) return limited

  const { storeSlug, orderId } = await params
  const membership = await db.storeMember.findFirst({
    where: { userId, role: "OWNER", store: { slug: storeSlug } },
    include: { store: { select: { id: true } } },
  })
  if (!membership) return NextResponse.json({ message: "Acceso denegado" }, { status: 403 })

  const payment = await db.payment.findFirst({
    where: { orderId, storeId: membership.store.id },
    select: { id: true, stripePaymentIntentId: true, status: true },
  })
  if (!payment) return NextResponse.json({ message: "Pago no encontrado" }, { status: 404 })
  if (payment.status === "REFUNDED") return NextResponse.json({ message: "El pago ya fue reembolsado" }, { status: 409 })
  if (payment.status !== "SUCCEEDED" || !payment.stripePaymentIntentId) {
    return NextResponse.json({ message: "El pago no puede reembolsarse" }, { status: 409 })
  }

  // reverse_transfer / refund_application_fee only exist on destination charges.
  // TEST and LEGACY platform charges have no transfer and Stripe rejects those flags.
  const intent = await stripe.paymentIntents.retrieve(payment.stripePaymentIntentId)
  const refund = await stripe.refunds.create({
    payment_intent: payment.stripePaymentIntentId,
    ...refundTransferOptions(intent),
    metadata: { orderId, paymentId: payment.id },
  }, { idempotencyKey: `order-refund:${payment.id}` })

  if (refund.status === "succeeded") {
    try {
      await completeFullRefund({
        paymentIntentId: payment.stripePaymentIntentId,
        refundId: refund.id,
        amountCents: refund.amount,
      })
    } catch {
      // Stripe already refunded the money; the charge.refunded webhook finishes the
      // order/stock update idempotently, so don't report a failure to the seller.
      return NextResponse.json({ id: refund.id, status: "pending", message: "Reembolso enviado. El pedido se actualizará en unos segundos." }, { status: 202 })
    }
  } else {
    await db.payment.update({ where: { id: payment.id }, data: { stripeRefundId: refund.id } })
  }

  return NextResponse.json({ id: refund.id, status: refund.status })
}
