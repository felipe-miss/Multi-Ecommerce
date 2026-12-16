type CustomerAccount = {
  name?: string | null
  email?: string | null
  phone?: string | null
} | null | undefined

type CustomerInfo = {
  fullName?: unknown
  name?: unknown
  email?: unknown
  phone?: unknown
}

function text(value: unknown) {
  return typeof value === "string" && value.trim() ? value.trim() : null
}

function readCustomerInfo(value: unknown): CustomerInfo {
  if (typeof value !== "string") return value && typeof value === "object" ? value as CustomerInfo : {}
  try {
    const parsed: unknown = JSON.parse(value)
    return parsed && typeof parsed === "object" ? parsed as CustomerInfo : {}
  } catch {
    return {}
  }
}

export function getOrderContact({
  customer,
  customerEmail,
  customerInfo,
}: {
  customer: CustomerAccount
  customerEmail?: string | null
  customerInfo?: unknown
}) {
  const info = readCustomerInfo(customerInfo)
  return {
    name: text(info.fullName) ?? text(info.name) ?? text(customer?.name),
    phone: text(info.phone) ?? text(customer?.phone),
    email: text(info.email) ?? text(customer?.email) ?? text(customerEmail),
  }
}

export function getSellerNextStep(status: string, paymentMethod: string, deliveryMethod?: string | null) {
  if (status === "AWAITING_CONFIRMATION" && paymentMethod === "TRANSFER") {
    return "Revisa tu banco y confirma la transferencia"
  }
  if (status === "PENDING_PAYMENT" && paymentMethod === "CASH_ON_DELIVERY") {
    return "Prepara el pedido; cobras al entregar"
  }
  if (status === "PAID") return "Prepara el pedido"
  if (status === "PROCESSING" && deliveryMethod === "PICKUP") return "Avisa al comprador que está listo"
  if (status === "PROCESSING" && deliveryMethod === "LOCAL_DELIVERY") return "Envía el pedido"
  if (status === "PROCESSING") return "Termina de preparar el pedido"
  return null
}

export function buildSellerWhatsAppUrl(phone: string | null | undefined, orderCode: string, storeName: string) {
  const digits = (phone ?? "").replace(/\D/g, "")
  const local = digits.length === 10 ? digits : digits.startsWith("521") && digits.length === 13 ? digits.slice(3) : digits.startsWith("52") && digits.length === 12 ? digits.slice(2) : null
  if (!local) return null
  const message = `Hola, te escribo de ${storeName} por tu pedido #${orderCode}.`
  return `https://wa.me/52${local}?text=${encodeURIComponent(message)}`
}
