import assert from "node:assert/strict"
import test from "node:test"
import { getSlugProblem, suggestSlugs, toStoreSlug } from "./store-slug"

test("convierte nombres con acentos y caracteres especiales", () => {
  assert.equal(toStoreSlug("Café Niño & Co."), "cafe-nino-co")
  assert.equal(toStoreSlug("  Panadería---Sol  "), "panaderia-sol")
})

test("limita el slug a 40 caracteres y conserva un formato válido", () => {
  const slug = toStoreSlug("a".repeat(50) + " tienda")
  assert.equal(slug.length, 40)
  assert.equal(getSlugProblem(slug), null)
})

test("detecta formatos inválidos y enlaces reservados", () => {
  assert.match(getSlugProblem("Café") ?? "", /letras minúsculas/)
  assert.match(getSlugProblem("dashboard") ?? "", /reservado/)
  assert.equal(getSlugProblem("cafe-nino"), null)
})

test("propone alternativas libres", () => {
  const taken = new Set(["cafe-nino-2", "cafe-nino-mx"])
  assert.deepEqual(suggestSlugs("cafe-nino", taken, "Puebla"), ["cafe-nino-puebla", "cafe-nino-3", "cafe-nino-4"])
})
