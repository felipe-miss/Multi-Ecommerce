/**
 * Mexican phone helpers. Stores keep whatever the seller typed; these helpers
 * turn it into the 10-digit national number WhatsApp needs.
 */

/** Returns the 10-digit national number, or null if the input is not a valid MX phone. */
export function normalizeMxPhone(input?: string | null): string | null {
  const digits = input?.replace(/\D/g, "") ?? ""
  let national: string | null = null

  if (digits.length === 10) national = digits
  else if (digits.length === 12 && digits.startsWith("52")) national = digits.slice(2)
  else if (digits.length === 13 && digits.startsWith("521")) national = digits.slice(3)

  if (!national || national.startsWith("0") || national.startsWith("1")) return null
  return national
}

/** "5512345678" -> "55 1234 5678", "9381234567" -> "938 123 4567". Returns the input untouched if it is not a valid MX phone. */
export function formatMxPhone(input?: string | null): string {
  const national = normalizeMxPhone(input)
  if (!national) return input?.trim() ?? ""
  // CDMX, Guadalajara y Monterrey usan lada de 2 dígitos; el resto, de 3.
  if (["55", "56", "33", "81"].includes(national.slice(0, 2))) {
    return `${national.slice(0, 2)} ${national.slice(2, 6)} ${national.slice(6)}`
  }
  return `${national.slice(0, 3)} ${national.slice(3, 6)} ${national.slice(6)}`
}

/** wa.me link for a MX phone, optionally with a prefilled message. Null if the phone is invalid. */
export function buildWhatsAppUrl(phone?: string | null, message?: string): string | null {
  const national = normalizeMxPhone(phone)
  if (!national) return null
  const base = `https://wa.me/52${national}`
  return message ? `${base}?text=${encodeURIComponent(message)}` : base
}
