import { isLocalDeliveryConfigured } from "@/lib/delivery"
import { formatPrice } from "@/lib/utils"

export type StoreFulfillment = {
  address?: string | null; phone?: string | null; openingHours?: string | null
  deliveryFee?: number | null; deliveryZone?: string | null; latitude?: number | null; longitude?: number | null
}

export function StoreFulfillmentInfo({ store, pickup = false, plain = false }: { store: StoreFulfillment; pickup?: boolean; plain?: boolean }) {
  const missingPickupItems = [
    !store.address && "dirección",
    !store.phone && "teléfono",
    !store.openingHours && "horario",
  ].filter(Boolean) as string[]
  const localDeliveryConfigured = isLocalDeliveryConfigured(store)

  return <div className={plain ? "space-y-1 text-sm break-words" : "space-y-2 rounded-xl border p-4 text-sm break-words"}>
    {pickup ? <>
      {store.address && <p>Dirección: {store.address}</p>}
      {store.phone && <p>Teléfono: {store.phone}</p>}
      {store.openingHours && <p>Horario: {store.openingHours}</p>}
      {missingPickupItems.length > 0 && <p role="status">Antes de ir, confirma con la tienda los datos que faltan: {missingPickupItems.join(", ")}.</p>}
    </> : <>
      {localDeliveryConfigured ? <>
        <p>Envío local: {store.deliveryFee ? formatPrice(store.deliveryFee) : "Gratis"}</p>
        <p>Zona de entrega: {store.deliveryZone}</p>
      </> : <p role="status">Esta tienda no ofrece entrega a domicilio por ahora.</p>}
    </>}
  </div>
}
