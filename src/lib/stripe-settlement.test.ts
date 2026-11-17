import assert from "node:assert/strict"
import test from "node:test"
import { requestManagedPayout, payableAmount, settlementReserveBps, type SettlementGateway } from "./stripe-settlement"

const store = { id: 'store', stripeAccountId: 'acct_test', stripeSettlementMode: 'MANAGED', stripeManagedAcceptedAt: new Date() }
function fixture() {
  let record: {id:string; amountCents:number; stripePayoutId:string|null; status:string; attempt:number} | null = null
  let calls = 0
  const keys: string[] = []
  const gateway: SettlementGateway = {
    async existing() { return record },
    async verifyAccount() {},
    async balance() { return 9700 },
    async reserve(input) { return record ??= { id:'record',amountCents:input.amountCents,stripePayoutId:null,status:'REQUESTED',attempt:1 } },
    async restart(_id,input) { if(!record||record.attempt!==input.previousAttempt) return null; record={...record,stripePayoutId:null,status:'REQUESTED',amountCents:input.amountCents,attempt:record.attempt+1}; return record },
    async pay(input) { calls++; keys.push(input.idempotencyKey); return {id:`po_test_${input.attempt}`,status:'pending'} },
    async save(_id,payout) { record = {...record!, stripePayoutId:payout.id,status:payout.status}; return record },
  }
  return {gateway, calls:()=>calls,keys,fail:()=>{record={...record!,status:'failed'}}}
}
const friday = new Date('2026-11-13T15:00:00Z')
test('settlement sends the available net balance once, without deducting commission twice', async()=>{
  const f=fixture()
  const a=await requestManagedPayout(store,'admin',9700,friday,f.gateway)
  const b=await requestManagedPayout(store,'admin',9700,friday,f.gateway)
  assert.equal(a.stripePayoutId,'po_test_1'); assert.equal(b.stripePayoutId,'po_test_1'); assert.equal(f.calls(),1)
})
test('non-Friday, own accounts, missing consent and stale amount cannot pay',async()=>{
  const f=fixture()
  await assert.rejects(requestManagedPayout(store,'admin',9700,new Date('2026-11-12T15:00:00Z'),f.gateway),/viernes/)
  await assert.rejects(requestManagedPayout({...store,stripeSettlementMode:'OWN'},'admin',9700,friday,f.gateway),/administrado/)
  await assert.rejects(requestManagedPayout({...store,stripeManagedAcceptedAt:null},'admin',9700,friday,f.gateway),/aceptación/)
  await assert.rejects(requestManagedPayout(store,'admin',10000,friday,f.gateway),/saldo cambió/)
  assert.equal(f.calls(),0)
})
test('uncertain Stripe response retries with the same stored amount and idempotency key',async()=>{
  const f=fixture(); const pay=f.gateway.pay; let fail=true
  f.gateway.pay=async input=>{ if(fail){fail=false;f.keys.push(input.idempotencyKey);throw new Error('network')} return pay(input) }
  await assert.rejects(requestManagedPayout(store,'admin',9700,friday,f.gateway),/network/)
  f.gateway.balance=async()=>0
  await requestManagedPayout(store,'admin',9700,friday,f.gateway)
  assert.equal(f.keys[0],f.keys[1])
})

test('failed payout can be re-sent the same Friday with a new attempt and idempotency key',async()=>{
  const f=fixture()
  await requestManagedPayout(store,'admin',9700,friday,f.gateway)
  f.fail()
  const again=await requestManagedPayout(store,'admin',9700,friday,f.gateway)
  assert.equal(again.attempt,2); assert.equal(again.stripePayoutId,'po_test_2'); assert.equal(f.calls(),2)
  assert.notEqual(f.keys[0],f.keys[1])
  // A paid/pending payout is never re-sent.
  await requestManagedPayout(store,'admin',9700,friday,f.gateway)
  assert.equal(f.calls(),2)
})

test('reserve keeps a share of the balance and negative balances pay nothing',async()=>{
  assert.equal(payableAmount(10000,1000),9000)
  assert.equal(payableAmount(9999,1000),8999)
  assert.equal(payableAmount(10000,0),10000)
  assert.equal(payableAmount(-2500,1000),0)
  assert.equal(payableAmount(0,0),0)
  assert.equal(settlementReserveBps({STRIPE_MANAGED_RESERVE_BPS:'1000'}),1000)
  assert.equal(settlementReserveBps({STRIPE_MANAGED_RESERVE_BPS:'-1'}),0)
  assert.equal(settlementReserveBps({STRIPE_MANAGED_RESERVE_BPS:'abc'}),0)
  assert.equal(settlementReserveBps({}),0)
  const f=fixture()
  await assert.rejects(requestManagedPayout(store,'admin',9700,friday,f.gateway,1000),/saldo cambió/)
  const paid=await requestManagedPayout(store,'admin',8730,friday,f.gateway,1000)
  assert.equal(paid.amountCents,8730)
  const neg=fixture(); neg.gateway.balance=async()=>-500
  await assert.rejects(requestManagedPayout(store,'admin',1,friday,neg.gateway),/saldo disponible/)
})
