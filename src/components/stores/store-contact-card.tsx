import { Clock3, MapPin, MessageCircle, Phone, Truck } from "lucide-react"
import { getStoreContact, type StoreContactStore } from "@/lib/store-contact"

export function StoreContactCard({ store }: { store: StoreContactStore }) {
  const contact = getStoreContact(store)
  return (
    <section id="contacto" aria-labelledby="store-contact-title" className="scroll-mt-24 rounded-2xl border border-border/50 bg-card p-5 shadow-sm">
      <h2 id="store-contact-title" className="mb-4 text-lg font-semibold">Contacto y ubicación</h2>
      <div className="space-y-4 text-sm">
        {contact.whatsappUrl && (
          <a
            href={contact.whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-green-600 px-4 py-2 font-medium text-white transition-colors hover:bg-green-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          >
            <MessageCircle className="h-4 w-4" aria-hidden="true" />
            Escribir por WhatsApp
          </a>
        )}
        {contact.phoneLabel && (
          <p className="flex items-start gap-3">
            <Phone className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <a href={`tel:${contact.phoneLabel.replace(/\s/g, "")}`} className="underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              {contact.phoneLabel}
            </a>
          </p>
        )}
        {contact.address && (
          <div className="flex items-start gap-3">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <p className="min-w-0 break-words">
              {contact.address}{" "}
              {contact.mapsUrl && <a href={contact.mapsUrl} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Ver en el mapa</a>}
            </p>
          </div>
        )}
        {contact.openingHours && (
          <p className="flex items-start gap-3 whitespace-pre-line">
            <Clock3 className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span>{contact.openingHours}</span>
          </p>
        )}
        <p className="flex items-start gap-3 whitespace-pre-line">
          <Truck className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span>{contact.delivery}</span>
        </p>
        {contact.missingPickupItems.length > 0 && (
          <p role="status" className="text-muted-foreground">Antes de ir, confirma con la tienda los datos que faltan: {contact.missingPickupItems.join(", ")}.</p>
        )}
      </div>
    </section>
  )
}
