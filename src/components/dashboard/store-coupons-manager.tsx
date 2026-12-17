"use client"

import { FormEvent, useState } from "react"
import { useRouter } from "next/navigation"
import { Copy } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { COUPON_STATUS_LABELS, formatCouponUsage, formatCouponValue, getCouponStatus, validateCouponWindow } from "@/lib/coupon-status"
import { formatPrice } from "@/lib/utils"

type Coupon = { id: string; code: string; name: string; type: "PERCENTAGE" | "FIXED"; value: number; minOrderAmount: number | null; maxRedemptions: number | null; redeemedCount: number; isActive: boolean; startsAt: Date | string | null; endsAt: Date | string | null; createdAt: Date | string }
type Props = { storeSlug: string; coupons: Coupon[] }

const dateFormat: Intl.DateTimeFormatOptions = { dateStyle: "medium", timeStyle: "short" }
const statusStyles = { active: "bg-emerald-100 text-emerald-800", scheduled: "bg-blue-100 text-blue-800", expired: "bg-muted text-muted-foreground", exhausted: "bg-amber-100 text-amber-800", paused: "bg-destructive/10 text-destructive" }

export function StoreCouponsManager({ storeSlug, coupons: initialCoupons }: Props) {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [coupons, setCoupons] = useState(initialCoupons)
  const [type, setType] = useState<"PERCENTAGE" | "FIXED">("PERCENTAGE")
  const [windowError, setWindowError] = useState<string | null>(null)

  async function createCoupon(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const formData = new FormData(form)
    const startsAtInput = String(formData.get("startsAt") ?? "").trim()
    const endsAtInput = String(formData.get("endsAt") ?? "").trim()
    const startsAt = startsAtInput ? new Date(startsAtInput).toISOString() : null
    const endsAt = endsAtInput ? new Date(endsAtInput).toISOString() : null
    const validationError = validateCouponWindow(startsAt, endsAt)
    setWindowError(validationError)
    if (validationError) return
    const payload = { name: String(formData.get("name") ?? "").trim(), code: String(formData.get("code") ?? "").trim(), type, value: Number(formData.get("value") ?? 0), minOrderAmount: formData.get("minOrderAmount") ? Number(formData.get("minOrderAmount")) : null, maxRedemptions: formData.get("maxRedemptions") ? Number(formData.get("maxRedemptions")) : null, startsAt, endsAt }
    setLoading(true)
    const res = await fetch(`/api/stores/${storeSlug}/coupons`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) })
    const data = await res.json().catch(() => ({}))
    setLoading(false)
    if (!res.ok) { toast.error(data.message ?? "No se pudo crear el cupón"); return }
    toast.success("Cupón creado")
    setCoupons((current) => [data.coupon as Coupon, ...current])
    form.reset()
    setType("PERCENTAGE")
    router.refresh()
  }

  async function removeCoupon(couponId: string) {
    setLoading(true)
    const res = await fetch(`/api/stores/${storeSlug}/coupons/${couponId}`, { method: "DELETE" })
    const data = await res.json().catch(() => ({}))
    setLoading(false)
    if (!res.ok) { toast.error(data.message ?? "No se pudo eliminar el cupón"); return }
    toast.success("Cupón eliminado")
    setCoupons((current) => current.filter((coupon) => coupon.id !== couponId))
    router.refresh()
  }

  async function copyCode(code: string) {
    try { await navigator.clipboard.writeText(code); toast.success("Código copiado") } catch { toast.error("No se pudo copiar el código. Intenta copiarlo manualmente.") }
  }

  const orderedCoupons = [...coupons].sort((a, b) => Number(getCouponStatus(b) === "active") - Number(getCouponStatus(a) === "active"))

  return (
    <div className="min-w-0 space-y-6">
      <Card>
        <CardHeader><CardTitle className="text-base">Nuevo cupón</CardTitle></CardHeader>
        <CardContent className="min-w-0">
          <form onSubmit={createCoupon} className="grid min-w-0 grid-cols-1 gap-4 md:grid-cols-2">
            <div className="min-w-0 space-y-1 md:col-span-2"><Label htmlFor="coupon-name">Nombre</Label><Input id="coupon-name" name="name" placeholder="10% de descuento" required className="w-full min-w-0" /></div>
            <div className="min-w-0 space-y-1"><Label htmlFor="coupon-code">Código</Label><Input id="coupon-code" name="code" placeholder="AHORRA10" required className="w-full min-w-0" /></div>
            <div className="min-w-0 space-y-1"><Label htmlFor="coupon-type">Tipo</Label><select id="coupon-type" name="type" value={type} onChange={(event) => setType(event.target.value as "PERCENTAGE" | "FIXED")} className="h-10 w-full min-w-0 rounded-md border border-input bg-background px-3 py-2 text-sm"><option value="PERCENTAGE">Porcentaje</option><option value="FIXED">Monto fijo</option></select></div>
            <div className="min-w-0 space-y-1"><Label htmlFor="coupon-value">Valor</Label><Input id="coupon-value" name="value" type="number" min="0" max={type === "PERCENTAGE" ? "100" : undefined} step="0.01" required className="w-full min-w-0" /><p className="text-xs text-muted-foreground">{type === "PERCENTAGE" ? "Porcentaje de 1 a 100" : "Monto en pesos"}</p></div>
            <div className="min-w-0 space-y-1"><Label htmlFor="coupon-minimum">Total mínimo</Label><Input id="coupon-minimum" name="minOrderAmount" type="number" min="0" step="0.01" placeholder="Opcional" className="w-full min-w-0" /></div>
            <div className="min-w-0 space-y-1"><Label htmlFor="coupon-limit">Usos máximos</Label><Input id="coupon-limit" name="maxRedemptions" type="number" min="1" step="1" placeholder="Opcional" className="w-full min-w-0" /></div>
            <div className="min-w-0 space-y-1"><Label htmlFor="coupon-start">Inicio</Label><Input id="coupon-start" name="startsAt" type="datetime-local" className="w-full min-w-0" /></div>
            <div className="min-w-0 space-y-1"><Label htmlFor="coupon-end">Fin</Label><Input id="coupon-end" name="endsAt" type="datetime-local" aria-invalid={Boolean(windowError)} aria-describedby={windowError ? "coupon-end-error" : undefined} className="w-full min-w-0" />{windowError && <p id="coupon-end-error" className="text-sm text-destructive" role="alert">{windowError}</p>}</div>
            <div className="min-w-0 md:col-span-2"><Button type="submit" disabled={loading}>{loading ? "Guardando..." : "Crear cupón"}</Button></div>
          </form>
        </CardContent>
      </Card>
      <div className="grid min-w-0 gap-4">
        {orderedCoupons.map((coupon) => { const status = getCouponStatus(coupon); return <Card key={coupon.id}><CardContent className="flex min-w-0 flex-col gap-4 p-6 md:flex-row md:items-center md:justify-between"><div className="min-w-0 space-y-2"><div className="flex min-w-0 flex-wrap items-center gap-2"><p className="min-w-0 break-words font-semibold">{coupon.name}</p><code className="max-w-full break-all rounded bg-muted px-2 py-0.5 text-xs">{coupon.code}</code><span className={`rounded-full px-2 py-1 text-xs font-medium ${statusStyles[status]}`}>{COUPON_STATUS_LABELS[status]}</span></div><p className="text-sm text-muted-foreground">{formatCouponValue(coupon.type, coupon.value)}{coupon.minOrderAmount !== null ? ` · mínimo ${formatPrice(coupon.minOrderAmount)}` : ""}</p><p className="text-sm text-muted-foreground">{formatCouponUsage(coupon.redeemedCount, coupon.maxRedemptions)}</p><div className="space-y-1 text-xs text-muted-foreground">{coupon.startsAt && <p>Inicia: {new Date(coupon.startsAt).toLocaleString("es-MX", dateFormat)}</p>}{coupon.endsAt && <p>Termina: {new Date(coupon.endsAt).toLocaleString("es-MX", dateFormat)}</p>}</div></div><div className="flex flex-wrap gap-2"><Button type="button" variant="outline" className="min-h-11" onClick={() => copyCode(coupon.code)} aria-label={`Copiar código ${coupon.code}`}><Copy />Copiar código</Button><Button type="button" variant="outline" className="min-h-11" onClick={() => removeCoupon(coupon.id)} disabled={loading}>Eliminar</Button></div></CardContent></Card> })}
        {coupons.length === 0 && <Card><CardContent className="p-6 text-sm text-muted-foreground">Aún no tienes cupones. Crea uno para premiar a tus clientes frecuentes.</CardContent></Card>}
      </div>
    </div>
  )
}
