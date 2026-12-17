import { buildWhatsAppUrl, formatMxPhone } from "@/lib/phone"
import { isLocalDeliveryConfigured, isValidDeliveryCoordinates } from "@/lib/delivery"
import { formatPrice } from "@/lib/utils"

export type StoreContactStore = {
  name: string
  address?: string | null
  phone?: string | null
  openingHours?: string | null
  deliveryZone?: string | null
  deliveryFee?: number | null
  latitude?: number | null
  longitude?: number | null
}

export type StoreContact = {
  whatsappUrl: string | null
  phoneLabel: string | null
  address: string | null
  mapsUrl: string | null
  openingHours: string | null
  delivery: string
  missingPickupItems: string[]
}

function clean(value?: string | null) {
  const trimmed = value?.trim() ?? ""
  return trimmed || null
}

export function getStoreContact(store: StoreContactStore): StoreContact {
  const address = clean(store.address)
  const phone = clean(store.phone)
  const openingHours = clean(store.openingHours)
  const whatsappUrl = buildWhatsAppUrl(
    phone,
    `Hola, vi tu tienda ${store.name} en AionSite y tengo una pregunta.`,
  )
  const phoneLabel = clean(formatMxPhone(phone))
  const mapsUrl = isValidDeliveryCoordinates(store.latitude, store.longitude)
    ? `https://www.google.com/maps/search/?api=1&query=${store.latitude},${store.longitude}`
    : address
      ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`
      : null
  const delivery = isLocalDeliveryConfigured(store)
    ? `Envío local: ${store.deliveryFee ? formatPrice(store.deliveryFee) : "Gratis"}\nZona de entrega: ${store.deliveryZone?.trim()}`
    : "Esta tienda no ofrece entrega a domicilio por ahora."
  const missingPickupItems = [
    !address && "dirección",
    !phone && "teléfono",
    !openingHours && "horario",
  ].filter((item): item is string => Boolean(item))

  return { whatsappUrl, phoneLabel, address, mapsUrl, openingHours, delivery, missingPickupItems }
}
