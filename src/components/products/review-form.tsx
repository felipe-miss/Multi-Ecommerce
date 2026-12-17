"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { Star } from "lucide-react"

type Props = {
  productId: string
  initialRating?: number
  initialComment?: string | null
}

export function ReviewForm({ productId, initialRating, initialComment }: Props) {
  const isEditing = initialRating !== undefined
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [rating, setRating] = useState(initialRating ?? 5)
  const [comment, setComment] = useState(initialComment ?? "")

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)

    try {
      const res = await fetch(`/api/products/${productId}/reviews`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rating, comment }),
      })

      if (!res.ok) {
        const err = await res.json()
        throw new Error(err.message ?? "Error al guardar la reseña")
      }

      toast.success(isEditing ? "Reseña actualizada" : "Reseña enviada")
      if (!isEditing) {
        setComment("")
        setRating(5)
      }
      router.refresh()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Error al guardar la reseña")
    } finally {
      setLoading(false)
    }
  }

  return (
    <form onSubmit={onSubmit} className="rounded-xl border p-4 space-y-4">
      <div>
        <Label className="mb-2 block">{isEditing ? "Editar tu reseña" : "Tu valoración"}</Label>
        <fieldset aria-label="Tu calificación" className="flex gap-1">
          {[1, 2, 3, 4, 5].map((value) => (
            <label
              key={value}
              className="flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-md text-yellow-400 transition-colors focus-within:outline-none focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2"
            >
              <input
                type="radio"
                name="rating"
                value={value}
                checked={rating === value}
                onChange={() => setRating(value)}
                className="sr-only"
              />
              <Star className={`h-5 w-5 ${value <= rating ? "fill-current" : "text-muted"}`} />
              <span className="sr-only">{value} de 5 estrellas</span>
            </label>
          ))}
        </fieldset>
        <p className="mt-1 text-sm text-muted-foreground">{rating} de 5 estrellas</p>
      </div>

      <div>
        <Label htmlFor="comment">Comentario</Label>
        <Textarea
          id="comment"
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder="Cuéntanos tu experiencia con este producto"
          maxLength={1000}
          rows={4}
        />
        <p className="mt-1 text-right text-xs text-muted-foreground">{comment.length}/1000 caracteres</p>
      </div>

      <Button type="submit" disabled={loading}>
        {loading ? "Guardando..." : isEditing ? "Guardar cambios" : "Publicar reseña"}
      </Button>
    </form>
  )
}
