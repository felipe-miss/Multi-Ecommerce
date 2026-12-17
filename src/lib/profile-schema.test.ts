import assert from "node:assert/strict"
import test from "node:test"
import { profileSchema } from "./profile-schema"

test("profileSchema accepts empty and valid Mexican phone values", () => {
  for (const phone of ["", "55 1234 5678", "+52 1 55 1234 5678"]) {
    const result = profileSchema.safeParse({ name: "Felipe", phone })
    assert.equal(result.success, true)
    if (result.success) assert.equal(result.data.phone, phone.trim())
  }
})

test("profileSchema rejects invalid phone values", () => {
  for (const phone of ["12345", "hola"]) {
    const result = profileSchema.safeParse({ name: "Felipe", phone })
    assert.equal(result.success, false)
    if (!result.success) {
      assert.equal(result.error.issues[0]?.message, "Escribe un celular de 10 dígitos, por ejemplo 55 1234 5678")
    }
  }
})
