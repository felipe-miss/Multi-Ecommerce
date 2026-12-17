import assert from "node:assert/strict"
import test from "node:test"
import { storeCreateSchema, storeUpdateSchema } from "./schemas"

const createData = {
  address: "Av. Reforma 123",
  phone: "55 1234 5678",
  openingHours: "Lunes a viernes de 9:00 a 18:00",
  name: "Tienda de prueba",
  slug: "tienda-de-prueba",
  description: null,
  cityId: null,
}

const updateData = {
  ...createData,
  deliveryZone: null,
  deliveryFee: null,
  latitude: null,
  longitude: null,
  logoUrl: null,
  bannerUrl: null,
  primaryColor: "#123456",
  fontFamily: "Inter",
  customDomain: null,
  isActive: true,
  transferEnabled: false,
  transferAccountName: null,
  transferAccountNumber: null,
  transferBank: null,
  transferReferencePrefix: null,
  transferReferenceExtra: null,
}

for (const [name, schema, base] of [
  ["creación", storeCreateSchema, createData],
  ["actualización", storeUpdateSchema, updateData],
] as const) {
  test(`acepta teléfonos MX válidos en ${name}`, () => {
    for (const phone of ["55 1234 5678", "+52 1 55 1234 5678"]) {
      const result = schema.safeParse({ ...base, phone })
      assert.equal(result.success, true)
      if (result.success) assert.equal(result.data.phone, phone)
    }
  })

  test(`rechaza teléfonos inválidos en ${name}`, () => {
    for (const phone of ["123456789", "llámame", ""]) {
      const result = schema.safeParse({ ...base, phone })
      assert.equal(result.success, false)
      if (!result.success) assert.equal(result.error.issues[0]?.message, "Escribe un celular de 10 dígitos, por ejemplo 55 1234 5678")
    }
  })
}
