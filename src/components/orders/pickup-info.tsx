import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { cn } from "@/lib/utils"
import { buildGoogleMapsSearchUrl } from "@/lib/delivery"

export type PickupInfoProps = {
  storeName?: string | null
  address?: string | null
  openingHours?: string | null
  phone?: string | null
  nextStepMessage?: string
  className?: string
}

export function PickupInfo({ storeName, address, openingHours, phone, nextStepMessage, className }: PickupInfoProps) {
  const normalizedAddress = address?.trim() || null
  const normalizedHours = openingHours?.trim() || null
  const normalizedPhone = phone?.trim() || null
  const mapsUrl = buildGoogleMapsSearchUrl({ formattedAddress: normalizedAddress })
  const missingAddress = !normalizedAddress
  const missingHours = !normalizedHours
  const confirmationMessage = missingAddress && missingHours
    ? "Confirma la dirección y el horario con la tienda antes de ir."
    : missingAddress
      ? "Confirma la dirección con la tienda antes de ir."
      : missingHours
        ? "Confirma el horario con la tienda antes de ir."
        : null

  return (
    <Card className={cn("text-left", className)}>
      <CardHeader>
        <CardTitle className="text-base">Recoges en tienda</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {storeName && <p className="font-medium">{storeName}</p>}
        {normalizedAddress && (
          <div className="space-y-1">
            <p><span className="text-muted-foreground">Dirección:</span> {normalizedAddress}</p>
            {mapsUrl && (
              <a href={mapsUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center text-primary underline underline-offset-4">
                Cómo llegar
              </a>
            )}
          </div>
        )}
        {normalizedHours && <p><span className="text-muted-foreground">Horario:</span> {normalizedHours}</p>}
        {normalizedPhone && (
          <p>
            <span className="text-muted-foreground">Teléfono:</span>{" "}
            <a href={`tel:${normalizedPhone.replace(/[^\d+]/g, "")}`} className="text-primary underline underline-offset-4">{normalizedPhone}</a>
          </p>
        )}
        {confirmationMessage && <p className="text-muted-foreground">{confirmationMessage}</p>}
        {nextStepMessage && <p className="text-muted-foreground">{nextStepMessage}</p>}
      </CardContent>
    </Card>
  )
}
