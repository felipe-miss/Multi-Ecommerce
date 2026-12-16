export function buildProductInquiryUrl(input: {
  phone?: string | null
  productName: string
  productUrl: string
}) {
  const digits = input.phone?.replace(/\D/g, "") ?? ""
  let nationalNumber: string | null = null

  if (digits.length === 10) nationalNumber = digits
  if (digits.length === 12 && digits.startsWith("52")) nationalNumber = digits.slice(2)
  if (digits.length === 13 && digits.startsWith("521")) nationalNumber = digits.slice(3)
  if (!nationalNumber) return null

  const message = `Hola, me interesa ${input.productName}: ${input.productUrl}. ¿Está disponible?`
  return `https://wa.me/52${nationalNumber}?text=${encodeURIComponent(message)}`
}
