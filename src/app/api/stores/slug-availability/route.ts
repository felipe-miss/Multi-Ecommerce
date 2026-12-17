import { NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { db } from "@/lib/db"
import { checkRateLimit, getClientAddress } from "@/lib/rate-limit"
import { getSlugProblem, suggestSlugs } from "@/lib/store-slug"

export async function GET(request: Request) {
  const session = await auth()
  if (!session?.user?.id) return NextResponse.json({ message: "No autorizado" }, { status: 401 })

  const rate = checkRateLimit(`store-slug:${session.user.id}:${getClientAddress(request)}`, 30, 60_000)
  if (!rate.allowed) {
    return NextResponse.json({ message: "Demasiadas comprobaciones. Intenta de nuevo en un momento." }, {
      status: 429,
      headers: { "Retry-After": String(rate.retryAfter) },
    })
  }

  const slug = new URL(request.url).searchParams.get("slug") ?? ""
  const problem = getSlugProblem(slug)
  if (problem) return NextResponse.json({ available: false, reason: problem, suggestions: suggestSlugs(slug, new Set()) })

  const existing = await db.store.findUnique({ where: { slug }, select: { id: true } })
  if (!existing) return NextResponse.json({ available: true })

  const suggestions = suggestSlugs(slug, new Set([slug]))
  const takenSuggestions = await db.store.findMany({ where: { slug: { in: suggestions } }, select: { slug: true } })
  const taken = new Set(takenSuggestions.map((store) => store.slug))
  return NextResponse.json({
    available: false,
    reason: "Ya está en uso.",
    suggestions: suggestSlugs(slug, new Set([slug, ...taken])),
  })
}
