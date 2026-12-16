import assert from "node:assert/strict"
import test from "node:test"
import { buildProductInquiryUrl } from "./product-inquiry"

test("buildProductInquiryUrl normaliza números mexicanos", () => {
  const input = { productName: "Taza azul", productUrl: "https://shop.aionsite.com.mx/tienda/taza" }
  const message = "Hola, me interesa Taza azul: https://shop.aionsite.com.mx/tienda/taza. ¿Está disponible?"

  assert.equal(buildProductInquiryUrl({ ...input, phone: "55 1234 5678" }), `https://wa.me/525512345678?text=${encodeURIComponent(message)}`)
  assert.equal(buildProductInquiryUrl({ ...input, phone: "+52 55 1234 5678" }), `https://wa.me/525512345678?text=${encodeURIComponent(message)}`)
  assert.equal(buildProductInquiryUrl({ ...input, phone: "+52 1 55 1234 5678" }), `https://wa.me/525512345678?text=${encodeURIComponent(message)}`)
})

test("buildProductInquiryUrl rechaza números no mexicanos", () => {
  const input = { phone: "12345", productName: "Taza", productUrl: "https://example.com/taza" }
  assert.equal(buildProductInquiryUrl(input), null)
  assert.equal(buildProductInquiryUrl({ ...input, phone: "52155123456789" }), null)
})
