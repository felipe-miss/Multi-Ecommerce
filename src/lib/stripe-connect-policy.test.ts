import assert from "node:assert/strict"
import test from "node:test"
import { settlementWindow, canUseStoreCard, managedConsent, oauthModeMatches, isManagedStripeAccount } from "./stripe-connect-policy"

test('managed recognition supports Accounts v2 controller properties without accepting Standard',()=>{
  assert.equal(isManagedStripeAccount({type:'none',country:'MX',controller:{is_controller:true,type:'application',stripe_dashboard:{type:'express'}}}),true)
  assert.equal(isManagedStripeAccount({type:'standard',country:'MX'}),false)
})

test("seller can hide card even in TEST; LIVE requires onboarding", () => {
  assert.equal(canUseStoreCard({ stripePaymentsEnabled: false, stripeOnboarded: true }, true), false)
  assert.equal(canUseStoreCard({ stripePaymentsEnabled: true, stripeOnboarded: false }, false), false)
  assert.equal(canUseStoreCard({ stripePaymentsEnabled: true, stripeOnboarded: false }, true), true)
})
test("settlement uses Mexico City Friday rather than UTC Friday", () => {
  assert.deepEqual(settlementWindow(new Date('2026-11-13T02:00:00Z')), { isFriday: false, date: '2026-11-12' })
  assert.deepEqual(settlementWindow(new Date('2026-11-13T15:00:00Z')), { isFriday: true, date: '2026-11-13' })
  assert.deepEqual(settlementWindow(new Date('2026-11-14T02:00:00Z')), { isFriday: true, date: '2026-11-13' })
  assert.equal(settlementWindow(new Date('2026-11-14T06:00:00Z')).isFriday, false)
})
test("managed consent is explicit and OAuth cannot cross TEST and LIVE", () => {
  assert.throws(()=>managedConsent(false), /aceptar/)
  assert.equal(managedConsent(true), 'managed-friday-v1')
  assert.equal(oauthModeMatches(false, true), true)
  assert.equal(oauthModeMatches(true, false), true)
  assert.equal(oauthModeMatches(true, true), false)
})
