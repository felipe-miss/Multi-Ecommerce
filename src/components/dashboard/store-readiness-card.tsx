import Link from "next/link"
import { ArrowRight, Check } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"
import type { StoreReadiness } from "@/lib/store-readiness"

export function StoreReadinessCard({ readiness, storeSlug }: { readiness: StoreReadiness; storeSlug: string }) {
  if (readiness.requiredPending === 0 && readiness.done === readiness.total) return null

  const pending = readiness.items.filter((item) => !item.done)
  const completed = readiness.items.filter((item) => item.done).map((item) => item.doneLabel)
  const percentage = readiness.total === 0 ? 0 : (readiness.done / readiness.total) * 100

  return (
    <Card>
      <CardHeader className="gap-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="text-base">Prepara tu tienda</CardTitle>
            <p className="mt-1 text-sm text-muted-foreground">
              {readiness.done} de {readiness.total} listos
              {readiness.requiredPending > 0 ? ". Completa lo que falta para recibir pedidos sin problemas." : ". Ya puedes vender; esto te ayuda a vender más."}
            </p>
          </div>
          <Link href={`/${storeSlug}`} className="inline-flex min-h-11 items-center gap-1 rounded-md text-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            Ver mi tienda
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
        <Progress value={percentage} aria-label={`Progreso de preparación: ${readiness.done} de ${readiness.total} listos`} />
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-3">
          {pending.map((item) => (
            <Link key={item.id} href={item.href} className="flex min-h-11 items-start justify-between gap-3 rounded-md border p-3 transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <span className="min-w-0">
                <span className="block text-sm font-medium">
                  {item.label}
                  {!item.required && <span className="font-normal text-muted-foreground"> · Recomendado</span>}
                </span>
                <span className="mt-1 block text-xs text-muted-foreground">{item.hint}</span>
              </span>
              <ArrowRight className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            </Link>
          ))}
        </div>
        {completed.length > 0 && (
          <p className="flex items-start gap-2 text-xs text-muted-foreground">
            <Check className="mt-0.5 h-4 w-4 shrink-0 text-green-600" aria-hidden="true" />
            <span>Listos: {completed.join(", ")}</span>
          </p>
        )}
      </CardContent>
    </Card>
  )
}
