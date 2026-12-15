import type { ReactNode } from "react"

type StatusPageProps = {
  title: string
  description: string
  actions: ReactNode
  referenceCode?: string
}

export function StatusPage({ title, description, actions, referenceCode }: StatusPageProps) {
  return (
    <div className="container mx-auto flex min-h-[50vh] max-w-2xl items-center justify-center px-4 py-16">
      <section className="w-full rounded-2xl border border-border bg-card p-6 text-center shadow-sm sm:p-10" aria-labelledby="status-page-title">
        <h1 id="status-page-title" className="text-2xl font-bold tracking-tight sm:text-3xl">{title}</h1>
        <p className="mx-auto mt-3 max-w-lg text-muted-foreground">{description}</p>
        {referenceCode && <p className="mt-4 text-xs text-muted-foreground">Referencia: {referenceCode}</p>}
        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">{actions}</div>
      </section>
    </div>
  )
}
