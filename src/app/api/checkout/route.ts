import { NextResponse } from "next/server"
import { Prisma } from "@prisma/client"
import { z } from "zod"
import { auth } from "@/lib/auth"
import { db } from "@/lib/db"
import { createTestCheckout, TestCheckoutExpiredError } from "@/lib/test-checkout"
import { isStripeTestMode } from "@/lib/stripe-test-mode"
import { stripeTestMisconfigured } from "@/lib/stripe-payment-policy"
import { stripe } from "@/lib/stripe"
import { checkOrderLimit, getEffectivePlan } from "@/lib/plan-limits"
import {
  releaseExpiredOrderReservations,
  releaseOrderReservation,
  RESERVATION_TTL_MS,
  STRIPE_CHECKOUT_TTL_SECONDS,
} from "@/lib/payment-lifecycle"
import { fromMinorUnits, toMinorUnits, nonnegativeMxnSchema } from "@/lib/money"
import { checkoutRecoveryAction } from "@/lib/checkout-recovery"
import { generateTransferCode, PAYMENT_METHOD_LABELS, PAYMENT_METHODS } from "@/lib/payment-methods"
import { sendOrderReceivedEmail, sendSellerNewOrderEmail } from "@/lib/email"
import { sendWhatsAppText } from "@/lib/whatsapp"
import { calculateCouponDiscount, ensureStripeCoupon, normalizeCouponCode } from "@/lib/store-coupons"
import { accumulateVariantQuantities, getVariantQuantityLimit, isValidVariantSelection, normalizeVariantOptions, productVariantIdentity } from "@/lib/product-variants"
import { DELIVERY_METHODS, isLocalDeliveryConfigured } from "@/lib/delivery"
import { checkoutCustomerSchema } from "@/lib/checkout-customer"
import { createLogger, serializeError } from "@/lib/observability"
import { checkRateLimit, getClientAddress } from "@/lib/rate-limit"
import { createOrderAccessToken } from "@/lib/order-access"
import { changeVariantStock } from "@/lib/variant-stock"

const logger = createLogger("checkout")

const checkoutSchema = z.object({
  checkoutToken: z.string().uuid(),
  expectedTotal: nonnegativeMxnSchema.optional(),
  storeId: z.string().min(1),
  paymentMethod: z.enum(PAYMENT_METHODS).default("STRIPE"),
  deliveryMethod: z.enum(DELIVERY_METHODS).default("PICKUP"),
  deliveryLocation: z.object({
    formattedAddress: z.string().trim().min(3).max(255),
    lat: z.number().finite().min(-90).max(90),
    lng: z.number().finite().min(-180).max(180),
    notes: z.string().max(500).optional().default(""),
  }).nullable().optional(),
  couponCode: z.string().max(32).optional(),
  customerInfo: checkoutCustomerSchema,
  items: z.array(z.object({
    id: z.string().min(1),
    productId: z.string().min(1),
    quantity: z.number().int().positive().max(99),
    variantKey: z.string().min(1).optional(),
    variantSelection: z.array(z.object({
      name: z.string().min(1).max(40),
      value: z.string().min(1).max(40),
    })).max(10).default([]),
  })).min(1).max(50),
})

type CouponData = {
  id: string
  code: string
  type: "PERCENTAGE" | "FIXED"
  value: number
  minOrderAmount: number | null
  maxRedemptions: number | null
  redeemedCount: number
  startsAt: Date | null
  endsAt: Date | null
  isActive: boolean
  stripeCouponId: string | null
}

async function loadCoupon(storeId: string, code: string) {
  return db.storeCoupon.findFirst({
    where: { storeId, code },
    select: {
      id: true,
      code: true,
      type: true,
      value: true,
      minOrderAmount: true,
      maxRedemptions: true,
      redeemedCount: true,
      startsAt: true,
      endsAt: true,
      isActive: true,
      stripeCouponId: true,
    },
  }) as Promise<CouponData | null>
}

export async function POST(req: Request) {
  const rate = checkRateLimit(`checkout:${getClientAddress(req)}`, 20, 10 * 60 * 1000)
  if (!rate.allowed) return NextResponse.json({ message: "Demasiadas solicitudes" }, { status: 429, headers: { "Retry-After": String(rate.retryAfter) } })
  const session = await auth()

  try {
    await releaseExpiredOrderReservations(5)
  } catch (error) {
    logger.error("reservation-cleanup-failed", {
      error: serializeError(error),
    })
  }

  const parsed = checkoutSchema.safeParse(await req.json())
  if (!parsed.success) return NextResponse.json({ message: "Carrito o datos invalidos" }, { status: 422 })

  const { checkoutToken, items, storeId, customerInfo, paymentMethod, deliveryMethod, deliveryLocation, couponCode: rawCouponCode } = parsed.data
  if (paymentMethod === "STRIPE") {
    const cardStore = await db.store.findFirst({ where: { id: storeId, isActive: true, deletedAt: null }, select: { stripePaymentsEnabled: true } })
    if (!cardStore?.stripePaymentsEnabled) return NextResponse.json({ message: "Esta tienda tiene deshabilitado el pago con tarjeta" }, { status: 409 })
  }
  if (paymentMethod === "STRIPE" && stripeTestMisconfigured()) {
    return NextResponse.json({ message: "Configura claves Stripe TEST válidas para usar el modo de prueba" }, { status: 409 })
  }
  const origin = isStripeTestMode() ? new URL(req.url).origin : process.env.NEXT_PUBLIC_APP_URL ?? new URL(req.url).origin
  let requestedCouponCode = rawCouponCode ? normalizeCouponCode(rawCouponCode) : null
  const customerEmail = customerInfo.email.trim().toLowerCase()
  const sessionEmail = session?.user?.email?.trim().toLowerCase() ?? null

  if (new Set(items.map((item) => item.id)).size !== items.length) {
    return NextResponse.json({ message: "No repitas la misma variante en el carrito" }, { status: 422 })
  }

  const customerId = session?.user?.id ?? null
  if (paymentMethod === "STRIPE" && isStripeTestMode()) {
    try {
      return NextResponse.json({ url: await createTestCheckout(parsed.data, customerId, origin) })
    } catch (error) {
      logger.error("test-checkout-failed", { error: serializeError(error) })
      if (error instanceof TestCheckoutExpiredError) return NextResponse.json({ message: error.message, code: "TEST_CHECKOUT_EXPIRED" }, { status: 409 })
      return NextResponse.json({ message: "No pudimos iniciar el pago TEST. Revisa disponibilidad, total y configuración." }, { status: 422 })
    }
  }

  let order = await db.order.findUnique({
    where: { checkoutToken },
    select: {
      id: true,
      customerId: true,
      customerEmail: true,
      storeId: true,
      paymentMethod: true,
      couponCode: true,
      stripeSessionId: true,
      platformFee: true,
      shippingFee: true,
      total: true,
      status: true,
      items: {
        select: {
          quantity: true,
          unitPrice: true,
          total: true,
          productSnapshot: true,
        },
      },
      coupon: {
        select: {
          id: true,
          code: true,
          type: true,
          value: true,
          minOrderAmount: true,
          maxRedemptions: true,
          redeemedCount: true,
          startsAt: true,
          endsAt: true,
          isActive: true,
          stripeCouponId: true,
        },
      },
    },
  })

  if (order && order.customerId === null && customerId && sessionEmail && order.customerEmail === sessionEmail) {
    order = await db.order.update({
      where: { id: order.id },
      data: { customerId },
      select: {
        id: true,
        customerId: true,
        customerEmail: true,
        storeId: true,
        paymentMethod: true,
        couponCode: true,
        stripeSessionId: true,
        platformFee: true,
        shippingFee: true,
        total: true,
        status: true,
        items: {
          select: {
            quantity: true,
            unitPrice: true,
            total: true,
            productSnapshot: true,
          },
        },
        coupon: {
          select: {
            id: true,
            code: true,
            type: true,
            value: true,
            minOrderAmount: true,
            maxRedemptions: true,
            redeemedCount: true,
            startsAt: true,
            endsAt: true,
            isActive: true,
            stripeCouponId: true,
          },
        },
      },
    })
  }

  if (order && order.customerId !== customerId && order.customerId !== null) {
    return NextResponse.json({ message: "Token de checkout invalido" }, { status: 409 })
  }

  if (order && order.storeId !== storeId) {
    return NextResponse.json({ message: "Token de checkout invalido" }, { status: 409 })
  }

  if (order && parsed.data.expectedTotal !== undefined && toMinorUnits(order.total) !== toMinorUnits(parsed.data.expectedTotal)) {
    return NextResponse.json({ message: "El importe de este intento cambió. Revisa el total actualizado antes de confirmar." }, { status: 409 })
  }

  if (order && order.paymentMethod !== paymentMethod) {
    return NextResponse.json({ message: "El metodo de pago del checkout ya no coincide" }, { status: 409 })
  }

  if (order) {
    const existingCouponCode = order.couponCode ?? order.coupon?.code ?? null
    if (!requestedCouponCode && existingCouponCode) {
      requestedCouponCode = existingCouponCode
    } else if (requestedCouponCode && existingCouponCode !== requestedCouponCode) {
      return NextResponse.json({ message: "El cupon del checkout ya no coincide" }, { status: 409 })
    }
  }

  if (order && order.status !== "PENDING") {
    return NextResponse.json({ message: "Este checkout ya fue procesado" }, { status: 409 })
  }

  let coupon: CouponData | null = order?.coupon ?? null

  if (!order && requestedCouponCode) {
    coupon = await loadCoupon(storeId, requestedCouponCode)
    if (!coupon) {
      return NextResponse.json({ message: "El cupon no existe para esta tienda" }, { status: 409 })
    }
  }

  if (!order) {
    try {
      order = await db.$transaction(async (tx) => {
        const [products, orderLimit, plan] = await Promise.all([
          tx.product.findMany({
            where: { id: { in: items.map((item) => item.productId) }, storeId, status: "ACTIVE", deletedAt: null },
            select: { id: true, price: true, images: true, sku: true, name: true, manageStock: true, stock: true, variantOptions: true },
          }),
          checkOrderLimit(storeId, tx),
          getEffectivePlan(storeId, tx),
        ])
        if (!orderLimit.ok) throw new Error(`ORDER_LIMIT:${orderLimit.count}:${orderLimit.max}`)
        if (products.length !== new Set(items.map((item) => item.productId)).size) throw new Error("PRODUCTS_UNAVAILABLE")

        const subtotalCents = items.reduce((sum, item) => {
          const product = products.find((candidate) => candidate.id === item.productId)!
          return sum + toMinorUnits(product.price) * item.quantity
        }, 0)
        const subtotal = fromMinorUnits(subtotalCents)
        const discountAmount = coupon ? calculateCouponDiscount(coupon, subtotal) ?? 0 : 0
        const discountCents = toMinorUnits(discountAmount)
        const finalSubtotalCents = Math.max(0, subtotalCents - discountCents)
        const fulfillment = await tx.store.findFirst({ where: { id: storeId, isActive: true, deletedAt: null }, select: { deliveryFee: true, deliveryZone: true, latitude: true, longitude: true } })
        if (!fulfillment) throw new Error("PRODUCTS_UNAVAILABLE")
        if (deliveryMethod === "LOCAL_DELIVERY" && !isLocalDeliveryConfigured(fulfillment)) throw new Error("DELIVERY_NOT_CONFIGURED")
        const shippingCents = deliveryMethod === "LOCAL_DELIVERY" ? toMinorUnits(fulfillment.deliveryFee ?? 0) : 0
        const finalSubtotal = fromMinorUnits(finalSubtotalCents + shippingCents)
        if (parsed.data.expectedTotal !== undefined && toMinorUnits(parsed.data.expectedTotal) !== toMinorUnits(finalSubtotal)) throw new Error("CHECKOUT_TOTAL_CHANGED")

        if (requestedCouponCode && !coupon) throw new Error("COUPON_NOT_FOUND")
        if (requestedCouponCode && discountAmount === 0) throw new Error("COUPON_INVALID")

        const requestedVariants = new Set<string>()
        const requestedVariantQuantities = new Map<string, number>()
        for (const item of items) {
          const product = products.find((candidate) => candidate.id === item.productId)!
          const variantOptions = normalizeVariantOptions(product.variantOptions ?? [])
          if (!isValidVariantSelection(variantOptions, item.variantSelection ?? [])) throw new Error("VARIANT_UNAVAILABLE")
          const variantIdentity = productVariantIdentity(product.id, item.variantSelection ?? [])
          if (requestedVariants.has(variantIdentity)) throw new Error("VARIANT_UNAVAILABLE")
          requestedVariants.add(variantIdentity)
          if (!product.manageStock) continue
          const variantLimit = getVariantQuantityLimit(variantOptions, item.variantSelection ?? [])
          const stockLimit = variantOptions.length > 0 && variantLimit !== null ? variantLimit : product.stock
          if (stockLimit < item.quantity || !accumulateVariantQuantities(product.id, variantOptions, item.variantSelection ?? [], item.quantity, requestedVariantQuantities)) throw new Error("STOCK_UNAVAILABLE")
          const changed = await tx.product.updateMany({
            where: { id: item.productId, storeId, status: "ACTIVE", deletedAt: null, stock: { gte: item.quantity } },
            data: { stock: { decrement: item.quantity } },
          })
          if (changed.count !== 1) throw new Error("STOCK_UNAVAILABLE")
          if (!(await changeVariantStock(tx, item.productId, item.variantSelection ?? [], -item.quantity))) throw new Error("STOCK_UNAVAILABLE")
        }

        const commissionRate = plan?.commissionRate ?? 0.05
        const platformFeeCents = Math.round(finalSubtotalCents * commissionRate)
        const platformFee = fromMinorUnits(platformFeeCents)

        if (coupon) {
          if (coupon.maxRedemptions === null) {
            await tx.storeCoupon.update({
              where: { id: coupon.id },
              data: { redeemedCount: { increment: 1 } },
            })
          } else {
            const claimed = await tx.storeCoupon.updateMany({
              where: { id: coupon.id, redeemedCount: { lt: coupon.maxRedemptions } },
              data: { redeemedCount: { increment: 1 } },
            })
            if (claimed.count !== 1) throw new Error("COUPON_LIMIT")
          }
        }

        const deliveryData = deliveryMethod === "LOCAL_DELIVERY"
          ? deliveryLocation
          : null

        if (deliveryMethod === "LOCAL_DELIVERY" && !deliveryData) {
          throw new Error("DELIVERY_LOCATION_REQUIRED")
        }

        return tx.order.create({
          data: {
            checkoutToken,
            storeId,
            customerId,
            customerEmail,
            status: paymentMethod === "CASH_ON_DELIVERY"
              ? "PENDING_PAYMENT"
              : paymentMethod === "TRANSFER"
                ? "AWAITING_CONFIRMATION"
                : "PENDING",
            reservationExpiresAt: paymentMethod === "STRIPE"
              ? new Date(Date.now() + RESERVATION_TTL_MS)
              : null,
            subtotal,
            platformFee,
            total: finalSubtotal,
            shippingFee: fromMinorUnits(shippingCents),
            couponId: coupon?.id ?? null,
            couponCode: coupon?.code ?? null,
            discountAmount,
            paymentMethod,
            transferCode: paymentMethod === "TRANSFER" ? generateTransferCode() : null,
            customerInfo: customerInfo as Prisma.InputJsonValue,
            notes: customerInfo.notes || null,
            delivery: {
              create: {
                storeId,
                method: deliveryMethod,
                status: "PENDING",
                formattedAddress: deliveryData?.formattedAddress ?? null,
                lat: deliveryData?.lat ?? null,
                lng: deliveryData?.lng ?? null,
                notes: deliveryData?.notes?.trim() || null,
              },
            },
            items: {
              create: items.map((item) => {
                const product = products.find((candidate) => candidate.id === item.productId)!
                const unitPrice = fromMinorUnits(toMinorUnits(product.price))
                return {
                  productId: product.id,
                  quantity: item.quantity,
                  unitPrice,
                  total: fromMinorUnits(toMinorUnits(unitPrice) * item.quantity),
                  productSnapshot: {
                    name: product.name,
                    price: unitPrice,
                    images: product.images,
                    sku: product.sku,
                    selectedOptions: item.variantSelection,
                  },
                }
              }),
            },
            payment: {
              create: {
                storeId,
                amount: finalSubtotal,
                currency: "mxn",
                platformFee,
                status: "PENDING",
              },
            },
          },
          include: {
            items: {
              select: {
                quantity: true,
                unitPrice: true,
                total: true,
                productSnapshot: true,
              },
            },
            coupon: {
              select: {
                id: true,
                code: true,
                type: true,
                value: true,
                minOrderAmount: true,
                maxRedemptions: true,
                redeemedCount: true,
                startsAt: true,
                endsAt: true,
                isActive: true,
                stripeCouponId: true,
              },
            },
          },
        })
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable })
    } catch (error) {
      if (error instanceof Error && error.message.startsWith("ORDER_LIMIT:")) {
        const [, count, max] = error.message.split(":")
        return NextResponse.json({ message: `Limite mensual de pedidos alcanzado (${count}/${max})` }, { status: 409 })
      }
      if (error instanceof Error && error.message === "PRODUCTS_UNAVAILABLE") {
        return NextResponse.json({ message: "Algunos productos no estan disponibles" }, { status: 400 })
      }
      if (error instanceof Error && error.message === "STOCK_UNAVAILABLE") {
        return NextResponse.json({ message: "Stock insuficiente" }, { status: 409 })
      }
      if (error instanceof Error && error.message === "VARIANT_UNAVAILABLE") {
        return NextResponse.json({ message: "Revisa las opciones seleccionadas de tus productos" }, { status: 400 })
      }
      if (error instanceof Error && error.message === "COUPON_NOT_FOUND") {
        return NextResponse.json({ message: "El cupon no existe para esta tienda" }, { status: 409 })
      }
      if (error instanceof Error && error.message === "COUPON_INVALID") {
        return NextResponse.json({ message: "El cupon no es valido para este pedido" }, { status: 409 })
      }
      if (error instanceof Error && error.message === "COUPON_LIMIT") {
        return NextResponse.json({ message: "El cupon ya alcanzo su limite de usos" }, { status: 409 })
      }
      if (error instanceof Error && error.message === "CHECKOUT_TOTAL_CHANGED") {
        return NextResponse.json({ message: "El total cambió. Revisa el importe actualizado antes de confirmar." }, { status: 409 })
      }
      if (error instanceof Error && error.message === "DELIVERY_NOT_CONFIGURED") {
        return NextResponse.json({ message: "La tienda aún no configura costo, zona y ubicación de entrega local" }, { status: 422 })
      }
      if (error instanceof Error && error.message === "DELIVERY_LOCATION_REQUIRED") {
        return NextResponse.json({ message: "Selecciona una ubicacion valida para entrega local" }, { status: 422 })
      }
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
        return NextResponse.json({ message: "El inventario cambio; revisa tu carrito" }, { status: 409 })
      }
      throw error
    }
  }

  if (paymentMethod === "CASH_ON_DELIVERY") {
    const store = await db.store.findUnique({
      where: { id: storeId },
      select: { cashOnDeliveryEnabled: true },
    })

    if (!store?.cashOnDeliveryEnabled) {
      await releaseOrderReservation(order.id)
      return NextResponse.json({ message: "La tienda aun no acepta pago al entregar" }, { status: 409 })
    }

    const orderForEmail = await db.order.findUnique({
      where: { id: order.id },
      select: {
        id: true,
        total: true,
        subtotal: true,
        discountAmount: true,
        paymentMethod: true,
        transferCode: true,
        customerInfo: true,
        items: {
          select: {
            quantity: true,
            unitPrice: true,
            total: true,
            productSnapshot: true,
          },
        },
        customer: { select: { email: true } },
        customerEmail: true,
        store: {
          select: {
            name: true,
            slug: true,
            logoUrl: true,
            primaryColor: true,
            members: {
              where: { role: { in: ["OWNER", "STAFF"] } },
              select: { user: { select: { email: true, phone: true } } },
            },
            transferAccountName: true,
            transferAccountNumber: true,
            transferBank: true,
            transferReferencePrefix: true,
            transferReferenceExtra: true,
          },
        },
      },
    })

    if (orderForEmail && !isStripeTestMode()) {
      const contactEmail = orderForEmail.customer?.email ?? orderForEmail.customerEmail ?? customerEmail
      const sellerEmails = orderForEmail.store.members.map((member) => member.user.email)
      const results = await Promise.allSettled([
        sendOrderReceivedEmail({
          email: contactEmail,
          orderId: orderForEmail.id,
          store: orderForEmail.store,
          items: orderForEmail.items.map((item) => {
            const snapshot = item.productSnapshot as {
              name?: unknown
              selectedOptions?: Array<{ name: string; value: string }>
            }
            return {
              name: typeof snapshot.name === "string" ? snapshot.name : "Producto",
              quantity: item.quantity,
              unitPrice: item.unitPrice,
              total: item.total,
              selectedOptions: Array.isArray(snapshot.selectedOptions) ? snapshot.selectedOptions : [],
            }
          }),
          total: orderForEmail.total,
          subtotal: orderForEmail.subtotal,
          discountAmount: orderForEmail.discountAmount,
          paymentMethodLabel: PAYMENT_METHOD_LABELS.CASH_ON_DELIVERY,
          customerInfo: orderForEmail.customerInfo as {
            fullName?: string | null
            phone?: string | null
            address?: string | null
            city?: string | null
            notes?: string | null
          },
        }),
        sendSellerNewOrderEmail({
          emails: sellerEmails,
          orderId: orderForEmail.id,
          store: orderForEmail.store,
          items: orderForEmail.items.map((item) => {
            const snapshot = item.productSnapshot as {
              name?: unknown
              selectedOptions?: Array<{ name: string; value: string }>
            }
            return {
              name: typeof snapshot.name === "string" ? snapshot.name : "Producto",
              quantity: item.quantity,
              unitPrice: item.unitPrice,
              total: item.total,
              selectedOptions: Array.isArray(snapshot.selectedOptions) ? snapshot.selectedOptions : [],
            }
          }),
          total: orderForEmail.total,
          subtotal: orderForEmail.subtotal,
          discountAmount: orderForEmail.discountAmount,
          paymentMethodLabel: PAYMENT_METHOD_LABELS.CASH_ON_DELIVERY,
          customerInfo: orderForEmail.customerInfo as {
            fullName?: string | null
            phone?: string | null
            address?: string | null
            city?: string | null
            notes?: string | null
          },
        }),
      ])
      results.forEach((result, index) => {
        if (result.status === "rejected") {
          console.error("No se pudo enviar correo de checkout", {
            orderId: orderForEmail.id,
            kind: index === 0 ? "customer" : "seller",
            error: result.reason instanceof Error ? result.reason.message : String(result.reason),
          })
        }
      })
    }

    const customerInfo = orderForEmail?.customerInfo as { phone?: string } | undefined
    const whatsappResult = await sendWhatsAppText({
      phone: customerInfo?.phone,
      message: `Tu pedido #${order.id.slice(-8).toUpperCase()} en ${orderForEmail?.store.name ?? "la tienda"} fue recibido.`,
    }).catch(() => null)
    if (whatsappResult?.ok) {
      await db.order.update({ where: { id: order.id }, data: { whatsappNotifiedAt: new Date() } })
    }

    return NextResponse.json({
      url: `${origin}/checkout/success?order_id=${order.id}&payment_method=cod&t=${createOrderAccessToken(order.id)}`,
    })
  }

  if (paymentMethod === "TRANSFER") {
    const store = await db.store.findUnique({
      where: { id: storeId },
      select: { transferEnabled: true },
    })

    if (!store?.transferEnabled) {
      await releaseOrderReservation(order.id)
      return NextResponse.json({ message: "La tienda aun no acepta pago por transferencia" }, { status: 409 })
    }

    const orderForEmail = await db.order.findUnique({
      where: { id: order.id },
      select: {
        id: true,
        total: true,
        subtotal: true,
        discountAmount: true,
        paymentMethod: true,
        transferCode: true,
        customerInfo: true,
        items: {
          select: {
            quantity: true,
            unitPrice: true,
            total: true,
            productSnapshot: true,
          },
        },
        customer: { select: { email: true } },
        customerEmail: true,
        store: {
          select: {
            name: true,
            slug: true,
            logoUrl: true,
            primaryColor: true,
            members: {
              where: { role: { in: ["OWNER", "STAFF"] } },
              select: { user: { select: { email: true, phone: true } } },
            },
            transferAccountName: true,
            transferAccountNumber: true,
            transferBank: true,
            transferReferencePrefix: true,
            transferReferenceExtra: true,
          },
        },
      },
    })

    if (orderForEmail && !isStripeTestMode()) {
      const contactEmail = orderForEmail.customer?.email ?? orderForEmail.customerEmail ?? customerEmail
      const sellerEmails = orderForEmail.store.members.map((member) => member.user.email)
      const results = await Promise.allSettled([
        sendOrderReceivedEmail({
          email: contactEmail,
          orderId: orderForEmail.id,
          store: orderForEmail.store,
          items: orderForEmail.items.map((item) => {
            const snapshot = item.productSnapshot as {
              name?: unknown
              selectedOptions?: Array<{ name: string; value: string }>
            }
            return {
              name: typeof snapshot.name === "string" ? snapshot.name : "Producto",
              quantity: item.quantity,
              unitPrice: item.unitPrice,
              total: item.total,
              selectedOptions: Array.isArray(snapshot.selectedOptions) ? snapshot.selectedOptions : [],
            }
          }),
          total: orderForEmail.total,
          subtotal: orderForEmail.subtotal,
          discountAmount: orderForEmail.discountAmount,
          paymentMethodLabel: PAYMENT_METHOD_LABELS.TRANSFER,
          transferCode: orderForEmail.transferCode,
          transferDetails: {
            transferAccountName: orderForEmail.store.transferAccountName,
            transferAccountNumber: orderForEmail.store.transferAccountNumber,
            transferBank: orderForEmail.store.transferBank,
            transferReferencePrefix: orderForEmail.store.transferReferencePrefix,
            transferReferenceExtra: orderForEmail.store.transferReferenceExtra,
          },
          customerInfo: orderForEmail.customerInfo as {
            fullName?: string | null
            phone?: string | null
            address?: string | null
            city?: string | null
            notes?: string | null
          },
        }),
        sendSellerNewOrderEmail({
          emails: sellerEmails,
          orderId: orderForEmail.id,
          store: orderForEmail.store,
          items: orderForEmail.items.map((item) => {
            const snapshot = item.productSnapshot as {
              name?: unknown
              selectedOptions?: Array<{ name: string; value: string }>
            }
            return {
              name: typeof snapshot.name === "string" ? snapshot.name : "Producto",
              quantity: item.quantity,
              unitPrice: item.unitPrice,
              total: item.total,
              selectedOptions: Array.isArray(snapshot.selectedOptions) ? snapshot.selectedOptions : [],
            }
          }),
          total: orderForEmail.total,
          subtotal: orderForEmail.subtotal,
          discountAmount: orderForEmail.discountAmount,
          paymentMethodLabel: PAYMENT_METHOD_LABELS.TRANSFER,
          customerInfo: orderForEmail.customerInfo as {
            fullName?: string | null
            phone?: string | null
            address?: string | null
            city?: string | null
            notes?: string | null
          },
          transferCode: orderForEmail.transferCode,
          transferDetails: {
            transferAccountName: orderForEmail.store.transferAccountName,
            transferAccountNumber: orderForEmail.store.transferAccountNumber,
            transferBank: orderForEmail.store.transferBank,
            transferReferencePrefix: orderForEmail.store.transferReferencePrefix,
            transferReferenceExtra: orderForEmail.store.transferReferenceExtra,
          },
        }),
      ])
      results.forEach((result, index) => {
        if (result.status === "rejected") {
          console.error("No se pudo enviar correo de checkout", {
            orderId: orderForEmail.id,
            kind: index === 0 ? "customer" : "seller",
            error: result.reason instanceof Error ? result.reason.message : String(result.reason),
          })
        }
      })
    }

    const customerInfo = orderForEmail?.customerInfo as { phone?: string } | undefined
    const whatsappResult = await sendWhatsAppText({
      phone: customerInfo?.phone,
      message: `Tu pedido #${order.id.slice(-8).toUpperCase()} en ${orderForEmail?.store.name ?? "la tienda"} fue recibido.`,
    }).catch(() => null)
    if (whatsappResult?.ok) {
      await db.order.update({ where: { id: order.id }, data: { whatsappNotifiedAt: new Date() } })
    }

    return NextResponse.json({
      url: `${origin}/checkout/success?order_id=${order.id}&payment_method=transfer&t=${createOrderAccessToken(order.id)}`,
    })
  }

  if (order.stripeSessionId) {
    const existingSession = await stripe.checkout.sessions.retrieve(order.stripeSessionId)
    if (existingSession.url && existingSession.status === "open") {
      return NextResponse.json({ url: existingSession.url })
    }
    if (existingSession.status === "complete") {
      return NextResponse.json({ url: `${origin}/checkout/success?session_id=${existingSession.id}` })
    }
    await releaseOrderReservation(order.id)
    return NextResponse.json({ message: "La sesion de pago expiro; inicia un checkout nuevo" }, { status: 409 })
  }

  const store = await db.store.findUnique({
    where: { id: storeId },
    select: { stripeAccountId: true, stripeOnboarded: true },
  })
  if (!isStripeTestMode() && (!store?.stripeAccountId || !store.stripeOnboarded)) {
    await releaseOrderReservation(order.id)
    return NextResponse.json({ message: "La tienda aun no puede recibir pagos" }, { status: 409 })
  }

  if (coupon && !coupon.stripeCouponId) {
    const stripeCouponId = await ensureStripeCoupon(coupon)
    await db.storeCoupon.update({ where: { id: coupon.id }, data: { stripeCouponId } })
    coupon = { ...coupon, stripeCouponId }
  }

  const lineItems = order.items.map((item) => {
    const snapshot = item.productSnapshot as { name?: unknown; images?: unknown }
    const name = typeof snapshot.name === "string" ? snapshot.name : "Producto"
    const images = Array.isArray(snapshot.images) ? snapshot.images.filter((value): value is string => typeof value === "string") : []
    return {
      price_data: {
        currency: "mxn" as const,
        product_data: { name, images: images.slice(0, 1) },
        unit_amount: toMinorUnits(item.unitPrice),
      },
      quantity: item.quantity,
    }
  })

  const checkoutParams = {
    mode: "payment",
    payment_method_types: ["card"] as Array<"card">,
    customer_email: customerEmail,
    client_reference_id: order.id,
    line_items: lineItems,
    ...(order.shippingFee > 0 ? { shipping_options: [{ shipping_rate_data: { type: "fixed_amount" as const, display_name: "Envío local", fixed_amount: { currency: "mxn", amount: toMinorUnits(order.shippingFee) } } }] } : {}),
    expires_at: Math.floor(Date.now() / 1000) + STRIPE_CHECKOUT_TTL_SECONDS,
    ...(coupon?.stripeCouponId ? { discounts: [{ coupon: coupon.stripeCouponId }] } : {}),
    payment_intent_data: {
      // Sandbox charges stay on the TEST platform; never use a seller live account.
      ...(!isStripeTestMode() && store?.stripeAccountId ? {
        application_fee_amount: toMinorUnits(order.platformFee),
        transfer_data: { destination: store.stripeAccountId },
      } : {}),
      metadata: { orderId: order.id, storeId },
    },
    success_url: `${origin}/checkout/success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origin}/cart`,
    metadata: { orderId: order.id, storeId },
  } as const
  const idempotencyOwner = session?.user?.id ?? customerEmail
  const idempotencyKey = `checkout:${idempotencyOwner}:${checkoutToken}`

  let checkoutSession
  try {
    checkoutSession = await stripe.checkout.sessions.create(checkoutParams, { idempotencyKey })
  } catch (firstError) {
    try {
      checkoutSession = await stripe.checkout.sessions.create(checkoutParams, { idempotencyKey })
    } catch {
      throw firstError
    }
  }

  try {
    await db.order.update({ where: { id: order.id }, data: { stripeSessionId: checkoutSession.id } })
  } catch (persistError) {
    const recovered = await stripe.checkout.sessions.retrieve(checkoutSession.id)
    try {
      await db.order.update({ where: { id: order.id }, data: { stripeSessionId: recovered.id } })
    } catch {
      const action = checkoutRecoveryAction(recovered.status)
      if (action === "expire_then_release") {
        await stripe.checkout.sessions.expire(recovered.id)
        await releaseOrderReservation(order.id)
      } else if (action === "release") {
        await releaseOrderReservation(order.id)
      }
      throw persistError
    }
    checkoutSession = recovered
  }

  if (!checkoutSession.url) {
    if (checkoutSession.status === "open") {
      await stripe.checkout.sessions.expire(checkoutSession.id)
    }
    await releaseOrderReservation(order.id)
    return NextResponse.json({ message: "Stripe no devolvio una sesion de pago utilizable" }, { status: 502 })
  }

  return NextResponse.json({ url: checkoutSession.url })
}
