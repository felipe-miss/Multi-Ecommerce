import { buildWhatsAppUrl } from "@/lib/phone"

export function buildProductInquiryUrl(input: {
  phone?: string | null
  productName: string
  productUrl: string
}) {
  const message = `Hola, me interesa ${input.productName}: ${input.productUrl}. ¿Está disponible?`
  return buildWhatsAppUrl(input.phone, message)
}
