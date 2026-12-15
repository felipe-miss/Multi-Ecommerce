import assert from "node:assert/strict"
import { test } from "node:test"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { StatusPage } from "@/components/public/status-page"

const actions = createElement("a", { href: "/search" }, "Explorar productos")

test("renders status content, actions and digest", () => {
  const html = renderToStaticMarkup(
    createElement(StatusPage, {
      title: "Algo salió mal",
      description: "Tu carrito sigue guardado.",
      actions,
      referenceCode: "abc123",
    })
  )

  assert.match(html, /Algo salió mal/)
  assert.match(html, /Explorar productos/)
  assert.match(html, /Referencia: abc123/)
})

test("does not render reference text without a digest", () => {
  const html = renderToStaticMarkup(
    createElement(StatusPage, {
      title: "No encontramos esta página",
      description: "Prueba otra ruta.",
      actions,
    })
  )

  assert.doesNotMatch(html, /Referencia:/)
})
