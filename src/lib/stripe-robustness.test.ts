import { test } from "node:test"
import assert from "node:assert/strict"
import { constructWithAnySecret, stripeWebhookSecrets } from "./stripe-webhook-secrets"
import { refundTransferOptions } from "./stripe-refund-policy"

test("acepta secreto de plataforma y de Connect en LIVE", () => {
  assert.deepEqual(stripeWebhookSecrets({ STRIPE_WEBHOOK_SECRET: "whsec_a", STRIPE_CONNECT_WEBHOOK_SECRET: "whsec_b" }), ["whsec_a", "whsec_b"])
})

test("en TEST usa solo secretos TEST e ignora vacíos o placeholders", () => {
  assert.deepEqual(stripeWebhookSecrets({ STRIPE_MODE: "test", STRIPE_TEST_WEBHOOK_SECRET: "whsec_t", STRIPE_TEST_CONNECT_WEBHOOK_SECRET: "", STRIPE_WEBHOOK_SECRET: "whsec_live" }), ["whsec_t"])
  assert.deepEqual(stripeWebhookSecrets({ STRIPE_WEBHOOK_SECRET: "whsec_..." , STRIPE_CONNECT_WEBHOOK_SECRET: "whsec_..." }), [])
})

test("verifica con el segundo secreto si el primero falla", () => {
  const event = constructWithAnySecret(["whsec_a", "whsec_b"], (s) => { if (s !== "whsec_b") throw new Error("firma"); return { id: "evt" } })
  assert.equal(event.id, "evt")
})

test("rechaza si ningún secreto valida o no hay secretos", () => {
  assert.throws(() => constructWithAnySecret(["whsec_a"], () => { throw new Error("firma") }), /firma/)
  assert.throws(() => constructWithAnySecret([], () => ({})), /no configurado/)
})

test("reembolso de destination charge revierte transferencia y comisión", () => {
  assert.deepEqual(refundTransferOptions({ transfer_data: { destination: "acct_1" }, application_fee_amount: 500 }), { reverse_transfer: true, refund_application_fee: true })
})

test("reembolso sin comisión solo revierte transferencia", () => {
  assert.deepEqual(refundTransferOptions({ transfer_data: { destination: "acct_1" }, application_fee_amount: null }), { reverse_transfer: true })
})

test("reembolso de cobro de plataforma (TEST/LEGACY) no manda flags de Connect", () => {
  assert.deepEqual(refundTransferOptions({ transfer_data: null }), {})
  assert.deepEqual(refundTransferOptions({}), {})
})
