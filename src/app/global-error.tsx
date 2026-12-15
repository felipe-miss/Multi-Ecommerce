"use client"

import { useEffect } from "react"
import * as Sentry from "@sentry/nextjs"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { StatusPage } from "@/components/public/status-page"
import "./globals.css"

export default function GlobalError({
  error,
  unstable_retry,
}: {
  error: Error & { digest?: string }
  unstable_retry: () => void
}) {
  useEffect(() => {
    Sentry.captureException(error)
  }, [error])

  return (
    <html lang="es-MX">
      <body className="min-h-full bg-background text-foreground">
        <StatusPage
          title="Algo salió mal"
          description="Tu carrito sigue guardado. Intenta cargar la página de nuevo o vuelve al inicio para continuar."
          referenceCode={error.digest}
          actions={
            <>
              <Button size="lg" onClick={() => unstable_retry()}>Intentar de nuevo</Button>
              <Button asChild size="lg" variant="outline">
                <Link href="/">Ir al inicio</Link>
              </Button>
            </>
          }
        />
      </body>
    </html>
  )
}
