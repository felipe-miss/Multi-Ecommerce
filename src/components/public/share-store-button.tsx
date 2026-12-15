"use client"

import { Share2 } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"

export function ShareStoreButton() {
  async function handleShare() {
    const url = window.location.href

    try {
      if (navigator.share) {
        await navigator.share({ title: document.title, url })
        return
      }

      await navigator.clipboard.writeText(url)
      toast.success("Enlace copiado")
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return
      toast.error("No se pudo copiar el enlace. Intenta copiarlo manualmente.")
    }
  }

  return (
    <Button
      type="button"
      variant="outline"
      size="icon"
      className="h-11 w-11 shrink-0 rounded-full"
      aria-label="Compartir tienda"
      onClick={handleShare}
    >
      <Share2 className="h-4 w-4" />
    </Button>
  )
}
