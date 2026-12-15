import assert from "node:assert/strict"
import test from "node:test"
import React from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { StoreFulfillmentInfo } from "../components/public/store-fulfillment"
import { PAYMENT_METHOD_DESCRIPTIONS, PAYMENT_METHOD_LABELS, stripePaymentPresentation } from "./payment-methods"

const renderFulfillment = (store: Parameters<typeof StoreFulfillmentInfo>[0]["store"], pickup = false) =>
  renderToStaticMarkup(React.createElement(StoreFulfillmentInfo, { store, pickup }))

test("usa etiquetas y descripción de pago para compradores", () => {
  assert.equal(PAYMENT_METHOD_LABELS.STRIPE, "Tarjeta de crédito o débito")
  assert.equal(PAYMENT_METHOD_LABELS.TRANSFER, "Transferencia bancaria")
  assert.equal(PAYMENT_METHOD_LABELS.CASH_ON_DELIVERY, "Pago contra entrega")
  assert.equal(PAYMENT_METHOD_DESCRIPTIONS.CASH_ON_DELIVERY, "Pagas al recibir tu pedido.")
  assert.deepEqual(stripePaymentPresentation(true), { label: "Tarjeta (TEST)", description: "Pago de prueba con Stripe. Sin cargos reales." })
})

test("muestra solo los datos de recogida disponibles", () => {
  const complete = renderFulfillment({ address: "Av. Reforma 10", phone: "55 1234 5678", openingHours: "Lun a vie" }, true)
  assert.match(complete, /Dirección: Av\. Reforma 10/)
  assert.match(complete, /Teléfono: 55 1234 5678/)
  assert.match(complete, /Horario: Lun a vie/)
  assert.doesNotMatch(complete, /confirma con la tienda/i)

  const partial = renderFulfillment({ address: "Av. Reforma 10", openingHours: "Lun a vie" }, true)
  assert.match(partial, /Dirección: Av\. Reforma 10/)
  assert.match(partial, /Horario: Lun a vie/)
  assert.doesNotMatch(partial, /Teléfono:/)
  assert.match(partial, /confirma con la tienda los datos que faltan: teléfono/i)

  const empty = renderFulfillment({}, true)
  assert.doesNotMatch(empty, /Dirección:|Teléfono:|Horario:/)
  assert.match(empty, /datos que faltan: dirección, teléfono, horario/i)
})

test("explica la disponibilidad de entrega y acepta tarifa cero", () => {
  const noFee = renderFulfillment({ deliveryFee: null, deliveryZone: "Centro" })
  assert.match(noFee, /no ofrece entrega a domicilio por ahora/i)
  assert.doesNotMatch(noFee, /Envío local:/)

  const noZone = renderFulfillment({ deliveryFee: 50 })
  assert.match(noZone, /no ofrece entrega a domicilio por ahora/i)
  assert.doesNotMatch(noZone, /Envío local:/)

  const paid = renderFulfillment({ deliveryFee: 50, deliveryZone: "Centro", latitude: 19.4, longitude: -99.1 })
  assert.match(paid, /Envío local: \$50\.00/)

  const free = renderFulfillment({ deliveryFee: 0, deliveryZone: "Centro", latitude: 19.4, longitude: -99.1 })
  assert.match(free, /Envío local: Gratis/)
  assert.match(free, /Zona de entrega: Centro/)
  assert.doesNotMatch(free, /no ofrece|confirma con la tienda/i)
})
