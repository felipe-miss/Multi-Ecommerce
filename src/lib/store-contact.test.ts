import assert from "node:assert/strict"
import test from "node:test"
import { getStoreContact } from "./store-contact"

test("getStoreContact builds phone, WhatsApp, map and delivery labels", () => {
  const contact = getStoreContact({
    name: "Café Roma",
    phone: "55 1234 5678",
    address: "Av. Reforma 10, CDMX",
    openingHours: "Lun a vie: 9:00 a 18:00\nSáb: 10:00 a 14:00",
    deliveryZone: "Centro",
    deliveryFee: 35,
    latitude: 19.4326,
    longitude: -99.1332,
  })

  assert.equal(contact.phoneLabel, "55 1234 5678")
  assert.match(contact.whatsappUrl ?? "", /https:\/\/wa\.me\/525512345678\?text=/)
  assert.equal(contact.mapsUrl, "https://www.google.com/maps/search/?api=1&query=19.4326,-99.1332")
  assert.equal(contact.delivery, "Envío local: $35.00\nZona de entrega: Centro")
  assert.deepEqual(contact.missingPickupItems, [])
})

test("getStoreContact falls back to address maps and omits empty fields", () => {
  const contact = getStoreContact({ name: "Tienda", phone: "", address: "  Calle 1  " })

  assert.equal(contact.whatsappUrl, null)
  assert.equal(contact.phoneLabel, null)
  assert.equal(contact.address, "Calle 1")
  assert.equal(contact.mapsUrl, "https://www.google.com/maps/search/?api=1&query=Calle%201")
  assert.equal(contact.openingHours, null)
  assert.equal(contact.delivery, "Esta tienda no ofrece entrega a domicilio por ahora.")
  assert.deepEqual(contact.missingPickupItems, ["teléfono", "horario"])
})
