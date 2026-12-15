import Link from "next/link"
import { Button } from "@/components/ui/button"
import { StatusPage } from "@/components/public/status-page"

export default function NotFound() {
  return (
    <StatusPage
      title="No encontramos esta página"
      description="Es posible que el enlace haya cambiado o que la página ya no esté disponible. Explora productos o encuentra una tienda para continuar."
      actions={
        <>
          <Button asChild size="lg">
            <Link href="/search">Explorar productos</Link>
          </Button>
          <Button asChild size="lg" variant="outline">
            <Link href="/stores">Ver tiendas</Link>
          </Button>
          <Button asChild size="lg" variant="ghost">
            <Link href="/">Ir al inicio</Link>
          </Button>
        </>
      }
    />
  )
}
