"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { profileSchema, type ProfileFormData } from "@/lib/profile-schema"

type Props = {
  user: {
    id: string
    name: string | null
    email: string
    phone: string | null
    image: string | null
  }
}

export function ProfileForm({ user }: Props) {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const { register, handleSubmit, setError, formState: { errors } } = useForm<ProfileFormData>({
    resolver: zodResolver(profileSchema),
    defaultValues: { name: user.name ?? "", phone: user.phone ?? "" },
  })

  async function onSubmit(data: ProfileFormData) {
    setLoading(true)
    try {
      const res = await fetch("/api/account/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      })
      if (!res.ok) {
        if (res.status === 422) {
          const error = await res.json().catch(() => null)
          const fieldErrors = error?.errors as Record<string, string[] | undefined> | undefined
          for (const field of ["name", "phone"] as const) {
            const message = fieldErrors?.[field]?.[0]
            if (message) setError(field, { type: "server", message })
          }
          return
        }
        throw new Error()
      }
      toast.success("Perfil actualizado")
      router.refresh()
    } catch {
      toast.error("Error al actualizar el perfil")
    } finally {
      setLoading(false)
    }
  }

  return (
    <Card>
      <CardHeader><CardTitle className="text-base">Información personal</CardTitle></CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="email">Correo electrónico</Label>
            <Input id="email" value={user.email} disabled className="bg-muted" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="name">Nombre</Label>
            <Input id="name" {...register("name")} />
            {errors.name && <p className="text-xs text-destructive">{errors.name.message}</p>}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="phone">Teléfono</Label>
            <Input id="phone" type="tel" inputMode="tel" autoComplete="tel" {...register("phone")} placeholder="55 1234 5678" aria-describedby="phone-help" />
            <p id="phone-help" className="text-xs text-muted-foreground">Si vendes en AionSite, te avisamos por WhatsApp cuando te paguen un pedido con tarjeta.</p>
            {errors.phone && <p className="text-xs text-destructive">{errors.phone.message}</p>}
          </div>
          <Button type="submit" disabled={loading}>{loading ? "Guardando..." : "Guardar cambios"}</Button>
        </form>
      </CardContent>
    </Card>
  )
}
