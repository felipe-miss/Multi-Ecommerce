type SnapshotOption = { name: string; value: string }

export type BuyerOrderItem = {
  quantity: number
  productName: string
  productSnapshot: unknown
}

export type BuyerOrderSummaryInput = {
  status: string
  paymentMethod: string
  deliveryMethod?: string | null
  items: BuyerOrderItem[]
  itemCount: number
}

export type BuyerOrderSummary = {
  firstProductName: string
  firstProductQuantity: number
  firstProductVariant: string | null
  additionalProductCount: number
  nextStep: string | null
}

function readSnapshot(snapshot: unknown) {
  if (!snapshot || typeof snapshot !== "object") return { name: null, selectedOptions: [] as SnapshotOption[] }

  const candidate = snapshot as { name?: unknown; selectedOptions?: unknown }
  const name = typeof candidate.name === "string" && candidate.name.trim() ? candidate.name.trim() : null
  const selectedOptions = Array.isArray(candidate.selectedOptions)
    ? candidate.selectedOptions.flatMap((entry) => {
        if (!entry || typeof entry !== "object") return []
        const option = entry as { name?: unknown; value?: unknown }
        return typeof option.name === "string" && option.name.trim() && typeof option.value === "string" && option.value.trim()
          ? [{ name: option.name.trim(), value: option.value.trim() }]
          : []
      })
    : []

  return { name, selectedOptions }
}

function nextStepForOrder({ status, paymentMethod, deliveryMethod }: BuyerOrderSummaryInput) {
  if (status === "AWAITING_CONFIRMATION" && paymentMethod === "TRANSFER") return "Espera la confirmación de tu transferencia."
  // The checkout only uses PENDING_PAYMENT for cash on delivery: there is nothing to pay yet.
  if (status === "PENDING_PAYMENT" && paymentMethod === "CASH_ON_DELIVERY") return "Pagas al recibir tu pedido."
  if (status === "PAID" && deliveryMethod === "PICKUP") return "Espera a que la tienda prepare tu pedido para recogerlo."
  if (status === "PROCESSING" && deliveryMethod === "PICKUP") return "Espera a que tu pedido esté listo para recogerlo."
  if (status === "PROCESSING" && deliveryMethod === "LOCAL_DELIVERY") return "Espera a que la tienda prepare tu pedido para entrega."
  if (status === "SHIPPED" && deliveryMethod === "LOCAL_DELIVERY") return "Espera la entrega de tu pedido."
  return null
}

export function getBuyerOrderSummary(input: BuyerOrderSummaryInput): BuyerOrderSummary {
  const firstItem = input.items[0]
  const snapshot = readSnapshot(firstItem?.productSnapshot)

  return {
    firstProductName: snapshot.name ?? firstItem?.productName ?? "Producto",
    firstProductQuantity: firstItem?.quantity ?? 0,
    firstProductVariant: snapshot.selectedOptions.length
      ? snapshot.selectedOptions.map((option) => `${option.name}: ${option.value}`).join(" · ")
      : null,
    additionalProductCount: Math.max(0, input.itemCount - 1),
    nextStep: nextStepForOrder(input),
  }
}
