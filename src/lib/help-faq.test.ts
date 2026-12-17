import assert from "node:assert/strict"
import { existsSync, readdirSync, statSync } from "node:fs"
import { join } from "node:path"
import test from "node:test"
import { helpFaq } from "./help-faq"

const appRoot = join(process.cwd(), "src", "app")

function routeExists(href: string) {
  let candidates = [appRoot]
  for (const segment of href.split("/").filter(Boolean)) {
    const next: string[] = []
    for (const candidate of candidates) {
      if (!existsSync(candidate)) continue
      for (const entry of readdirSync(candidate)) {
        const entryPath = join(candidate, entry)
        if (!statSync(entryPath).isDirectory()) continue
        if (entry === segment || (entry.startsWith("(") && entry.endsWith(")"))) next.push(entryPath)
      }
    }
    candidates = next
  }
  return candidates.some((candidate) => ["page.tsx", "page.ts", "page.jsx", "page.js"].some((file) => existsSync(join(candidate, file))))
}

test("las preguntas frecuentes tienen ids y contenido completos", () => {
  const ids = helpFaq.map((faq) => faq.id)
  assert.equal(new Set(ids).size, ids.length)
  assert.ok(helpFaq.every((faq) => faq.question.trim() && faq.answer.trim()))
  assert.ok(helpFaq.filter((faq) => faq.audience === "buyer").length >= 5)
  assert.ok(helpFaq.filter((faq) => faq.audience === "seller").length >= 5)
})

test("los enlaces internos apuntan a rutas existentes", () => {
  for (const faq of helpFaq) {
    if (!faq.link) continue
    assert.ok(faq.link.href.startsWith("/"), `${faq.id}: enlace interno inválido`)
    assert.ok(routeExists(faq.link.href), `${faq.id}: ruta inexistente ${faq.link.href}`)
  }
})
