"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { useForm, useWatch } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { normalizeMxPhone } from "@/lib/phone"
import { getSlugProblem, toStoreSlug } from "@/lib/store-slug"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"

const schema = z.object({
  address: z.string().trim().min(5, "Dirección requerida").max(500),
  phone: z.string().trim().max(30).refine((value) => normalizeMxPhone(value) !== null, "Escribe un celular de 10 dígitos, por ejemplo 55 1234 5678"),
  openingHours: z.string().trim().min(3, "Horario requerido").max(300),

  name: z.string().min(2, "Mínimo 2 caracteres").max(60, "Máximo 60 caracteres"),
  slug: z
    .string()
    .min(2, "Mínimo 2 caracteres")
    .max(40, "Máximo 40 caracteres")
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Solo letras minúsculas, números y guiones"),
  description: z.string().max(300, "Máximo 300 caracteres").optional(),
})
type FormData = z.infer<typeof schema>

export function OnboardingForm({ planId }: { planId: string | null }) {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [slugStatus, setSlugStatus] = useState<{ state: "idle" | "checking" | "available" | "unavailable" | "error"; reason?: string; suggestions?: string[]; slug?: string }>({ state: "idle" })

  useEffect(() => {
    if (!planId) router.replace("/plans")
  }, [planId, router])

  const { register, handleSubmit, setValue, setError, clearErrors, control, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
  })

  const slug = useWatch({ control, name: "slug" }) ?? ""
  const slugRegistration = register("slug")
  const slugProblem = slug ? getSlugProblem(slug) : null

  useEffect(() => {
    if (!slug || slugProblem) return
    const controller = new AbortController()
    const timeout = window.setTimeout(async () => {
      setSlugStatus({ state: "checking", slug })
      try {
        const response = await fetch(`/api/stores/slug-availability?slug=${encodeURIComponent(slug)}`, { signal: controller.signal })
        const payload = await response.json()
        if (!response.ok) throw new Error(payload.message ?? "No se pudo comprobar el enlace")
        setSlugStatus({ state: payload.available ? "available" : "unavailable", reason: payload.reason, suggestions: payload.suggestions, slug })
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return
        setSlugStatus({ state: "error", slug })
      }
    }, 400)
    return () => {
      window.clearTimeout(timeout)
      controller.abort()
    }
  }, [slug, slugProblem])

  const currentSlugStatus = !slug || slugProblem
    ? { state: slugProblem ? "unavailable" as const : "idle" as const, reason: slugProblem ?? undefined }
    : slugStatus.slug === slug ? slugStatus : { state: "checking" as const }

  function handleNameChange(e: React.ChangeEvent<HTMLInputElement>) {
    setValue("name", e.target.value)
    setValue("slug", toStoreSlug(e.target.value), { shouldValidate: true })
  }

  async function onSubmit(data: FormData) {
    if (!planId) {
      setLoading(false)
      return
    }

    setLoading(true)
    const res = await fetch("/api/stores", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    })

    if (!res.ok) {
      const err = await res.json()
      if (res.status === 409) setError("slug", { type: "server", message: err.message ?? "Ese enlace ya está en uso." })
      toast.error(err.message ?? "Error al crear la tienda")
      setLoading(false)
      return
    }

    const { slug: storeSlug } = await res.json()

    const checkout = await fetch(`/api/stores/${storeSlug}/subscription`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "checkout",
        planId,
        checkoutToken: crypto.randomUUID(),
      }),
    })
    const payload = await checkout.json().catch(() => ({}))
    setLoading(false)
    if (!checkout.ok || !payload.url) {
      toast.error(payload.message ?? "No se pudo abrir el pago del plan")
      return
    }
    window.location.assign(payload.url)
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-muted/30">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center">
          <h1 className="text-2xl font-bold">Crea tu tienda</h1>
          <p className="text-muted-foreground mt-1">Tarda menos de 2 minutos.</p>
          {planId && (
            <p className="mt-2 text-sm text-primary">Vas a continuar con la compra del plan seleccionado.</p>
          )}
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Información básica</CardTitle>
            <CardDescription>El nombre de tu negocio o emprendimiento</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div className="space-y-1">
                <Label htmlFor="store-name">Nombre de la tienda</Label>
                <Input id="store-name"
                  placeholder="Ej: Artesanías Rosario"
                  {...register("name")}
                  onChange={handleNameChange}
                />
                {errors.name && <p className="text-xs text-destructive">{errors.name.message}</p>}
              </div>

              <div className="space-y-1">
                <Label htmlFor="store-slug">URL de tu tienda</Label>
                <div className="flex items-center gap-0">
                  <span className="flex items-center px-3 h-9 text-sm text-muted-foreground bg-muted border border-r-0 rounded-l-md border-input">
                    /
                  </span>
                  <Input id="store-slug"
                    className="rounded-l-none"
                    placeholder="artesanias-rosario"
                    {...slugRegistration}
                    onChange={(event) => {
                      void slugRegistration.onChange(event)
                      clearErrors("slug")
                      setValue("slug", event.target.value.toLowerCase().replace(/\s+/g, "-"), { shouldValidate: true })
                    }}
                  />
                </div>
                {slug && !errors.slug && (currentSlugStatus.state === "checking" || currentSlugStatus.state === "error") && (
                  <p className="text-xs text-muted-foreground">
                    Tu tienda quedará en: <span className="font-medium text-foreground">/{slug}</span>
                  </p>
                )}
                {errors.slug && <p className="text-xs text-destructive">{errors.slug.message}</p>}
                {!errors.slug && currentSlugStatus.state === "checking" && <p className="text-xs text-muted-foreground" aria-live="polite">Comprobando…</p>}
                {!errors.slug && currentSlugStatus.state === "available" && <p className="text-xs text-green-700" aria-live="polite">Disponible: shop.aionsite.com.mx/{slug}</p>}
                {!errors.slug && currentSlugStatus.state === "unavailable" && (
                  <div className="space-y-2" aria-live="polite">
                    <p className="text-xs text-destructive">{currentSlugStatus.reason ?? "Ya está en uso."}</p>
                    {currentSlugStatus.suggestions && currentSlugStatus.suggestions.length > 0 && <div className="flex flex-wrap gap-2">
                      {currentSlugStatus.suggestions.map((suggestion) => <button key={suggestion} type="button" className="min-h-11 rounded-md border px-3 text-sm underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" onClick={() => setValue("slug", suggestion, { shouldValidate: true })}>{suggestion}</button>)}
                    </div>}
                  </div>
                )}
                {!errors.slug && currentSlugStatus.state === "error" && <p className="text-xs text-muted-foreground" aria-live="polite">No pudimos comprobarlo. Puedes continuar y lo validaremos al crear la tienda.</p>}
              </div>

              <div className="space-y-1">
                <Label htmlFor="store-description">
                  Descripción <span className="text-muted-foreground font-normal">(opcional)</span>
                </Label>
                <Textarea id="store-description"
                  placeholder="¿Qué vendes? ¿A quién le vendes?"
                  rows={3}
                  className="resize-none"
                  {...register("description")}
                />
                {errors.description && <p className="text-xs text-destructive">{errors.description.message}</p>}
              </div>


              {([['address', 'Dirección de la tienda'], ['phone', 'Teléfono de contacto'], ['openingHours', 'Horario de atención']] as const).map(([field, label]) => (
                <div key={field} className="space-y-1"><Label htmlFor={field}>{label}</Label><Input id={field} {...register(field)} required />{errors[field] && <p className="text-sm text-destructive">{errors[field]?.message}</p>}</div>
              ))}
              <Button type="submit" className="w-full" size="lg" disabled={loading || currentSlugStatus.state === "unavailable"}>
                {loading
                  ? "Creando tienda y abriendo pago..."
                  : "Crear tienda y adquirir plan"}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
