import { RESERVED_STORE_SLUGS } from "./schemas"

const STORE_SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

export function toStoreSlug(value: string) {
  const normalized = value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")

  return normalized.slice(0, 40).replace(/^-+|-+$/g, "")
}

export function getSlugProblem(slug: string) {
  if (!STORE_SLUG_PATTERN.test(slug) || slug.length < 2 || slug.length > 40) {
    return "Usa solo letras minúsculas, números y guiones, con entre 2 y 40 caracteres."
  }
  if (RESERVED_STORE_SLUGS.has(slug)) return "Ese enlace está reservado por el sistema."
  return null
}

export function suggestSlugs(base: string, taken: Set<string>, city?: string) {
  const cleanBase = toStoreSlug(base) || "tienda"
  const suffixes = ["2", "mx", city ? toStoreSlug(city) : "3"]
  const fallbackNumber = city ? 3 : 4
  const suggestions: string[] = []

  for (let index = 0; suggestions.length < 3; index += 1) {
    const suffix = suffixes[index] ?? String(fallbackNumber + index - suffixes.length)
    if (!suffix) continue
    const prefix = cleanBase.slice(0, Math.max(1, 40 - suffix.length - 1)).replace(/-+$/, "")
    const candidate = `${prefix}-${suffix}`
    if (getSlugProblem(candidate) || taken.has(candidate) || suggestions.includes(candidate)) continue
    suggestions.push(candidate)
  }
  return suggestions
}
