import { settlementWindow } from "./stripe-connect-policy"
type Record = { id: string; amountCents: number; stripePayoutId: string | null; status: string; attempt: number }
type Payout = { id: string; status: string }
export type SettlementGateway = {
  existing(accountId: string, date: string): Promise<Record | null>
  verifyAccount(accountId: string, storeId: string): Promise<void>
  balance(accountId: string): Promise<number>
  reserve(input: { storeId: string; accountId: string; date: string; amountCents: number; actor: string }): Promise<Record>
  /** Reopens a failed/canceled payout of the same Friday with a new amount and attempt number. */
  restart(id: string, input: { amountCents: number; actor: string; previousAttempt: number }): Promise<Record | null>
  pay(input: { accountId: string; amountCents: number; idempotencyKey: string; recordId: string; storeId: string; attempt: number }): Promise<Payout>
  save(id: string, payout: Payout): Promise<Record>
}

export const RETRYABLE_PAYOUT_STATUSES = ["failed", "canceled"]

/** Reserve in basis points (100 = 1%) kept on the seller balance to absorb refunds/disputes. */
export function settlementReserveBps(env: { [key: string]: string | undefined } = process.env) {
  const raw = Number(env.STRIPE_MANAGED_RESERVE_BPS ?? 0)
  return Number.isInteger(raw) && raw >= 0 && raw <= 5000 ? raw : 0
}

/** What can be paid out after keeping the reserve. Negative balances (refunds after a payout) pay nothing. */
export function payableAmount(availableCents: number, reserveBps: number) {
  if (!Number.isSafeInteger(availableCents) || availableCents <= 0) return 0
  return availableCents - Math.ceil((availableCents * reserveBps) / 10_000)
}

export async function requestManagedPayout(
  store: { id: string; stripeAccountId: string | null; stripeSettlementMode: string; stripeManagedAcceptedAt: Date | null },
  actor: string, expectedAmountCents: number, now: Date, gateway: SettlementGateway, reserveBps = 0,
) {
  const window = settlementWindow(now)
  if (!window.isFriday) throw new Error("Las liquidaciones se autorizan los viernes, hora de Ciudad de México")
  if (store.stripeSettlementMode !== 'MANAGED' || !store.stripeAccountId) throw new Error('La tienda no usa cobro administrado')
  if (!store.stripeManagedAcceptedAt) throw new Error('Falta la aceptación del vendedor')
  await gateway.verifyAccount(store.stripeAccountId,store.id)
  let record = await gateway.existing(store.stripeAccountId,window.date)
  const retryingFailed = Boolean(record?.stripePayoutId && RETRYABLE_PAYOUT_STATUSES.includes(record.status))
  if (record?.stripePayoutId && !retryingFailed) return record
  if (!record || retryingFailed) {
    const amount = payableAmount(await gateway.balance(store.stripeAccountId), reserveBps)
    if (amount <= 0) throw new Error('No hay saldo disponible para liquidar')
    if (amount !== expectedAmountCents) throw new Error('El saldo cambió. Actualiza y revisa el importe')
    record = record && retryingFailed
      ? await gateway.restart(record.id,{amountCents:amount,actor,previousAttempt:record.attempt})
      : await gateway.reserve({storeId:store.id,accountId:store.stripeAccountId,date:window.date,amountCents:amount,actor})
    if (!record) throw new Error('Otra persona ya reintentó esta liquidación. Actualiza la página.')
  }
  if (record.stripePayoutId) return record
  const payout = await gateway.pay({accountId:store.stripeAccountId,amountCents:record.amountCents,idempotencyKey:`seller-payout:${record.id}:${record.attempt}`,recordId:record.id,storeId:store.id,attempt:record.attempt})
  return gateway.save(record.id,payout)
}
