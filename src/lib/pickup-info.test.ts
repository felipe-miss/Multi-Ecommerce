import assert from "node:assert/strict"
import test from "node:test"
import React from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { PickupInfo } from "@/components/orders/pickup-info"

function render(props: React.ComponentProps<typeof PickupInfo>) {
  return renderToStaticMarkup(React.createElement(PickupInfo, props))
}

test("pickup info renders complete store details and links", () => {
  const html = render({ storeName: "Tienda Centro", address: "Av. Juárez 10, Campeche", openingHours: "Lun a sáb, 9:00 a 18:00", phone: "+52 981 123 4567" })

  assert.match(html, /Tienda Centro/)
  assert.match(html, /Av\. Juárez 10, Campeche/)
  assert.match(html, /Horario:/)
  assert.match(html, /href="https:\/\/www\.google\.com\/maps\/search\/\?api=1&amp;query=Av\.%20Ju%C3%A1rez%2010%2C%20Campeche"/)
  assert.match(html, /href="tel:\+529811234567"/)
})

test("pickup info asks to confirm a missing address", () => {
  const html = render({ storeName: "Tienda Centro", openingHours: "Lun a sáb", phone: "+52 981 123 4567" })

  assert.match(html, /Confirma la dirección con la tienda antes de ir\./)
  assert.doesNotMatch(html, /Sin dirección registrada/)
})

test("pickup info handles missing store data", () => {
  const html = render({})

  assert.match(html, /Recoges en tienda/)
  assert.match(html, /Confirma la dirección y el horario con la tienda antes de ir\./)
  assert.doesNotMatch(html, /Cómo llegar|tel:/)
})
