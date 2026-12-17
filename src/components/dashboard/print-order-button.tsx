"use client"

import { Printer } from "lucide-react"
import { Button } from "@/components/ui/button"

export function PrintOrderButton() {
  return (
    <Button type="button" variant="outline" size="sm" className="min-h-11" onClick={() => window.print()}>
      <Printer aria-hidden="true" />
      Imprimir hoja de pedido
    </Button>
  )
}
