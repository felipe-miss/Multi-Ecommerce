export type StripeSettlementMode = "LEGACY" | "MANAGED" | "OWN"
export function isManagedStripeAccount(account: {type?:string;country?:string;controller?:{is_controller?:boolean;type?:string;stripe_dashboard?:{type?:string}}}) {
  return account.country === 'MX' && (account.type === 'express' || (account.controller?.is_controller === true && account.controller.type === 'application' && account.controller.stripe_dashboard?.type === 'express'))
}
export function canUseStoreCard(store: { stripePaymentsEnabled: boolean; stripeOnboarded: boolean }, testMode: boolean) {
  return store.stripePaymentsEnabled && (testMode || store.stripeOnboarded)
}
export function managedConsent(accepted: boolean) {
  if (!accepted) throw new Error("Debes aceptar las condiciones de liquidación de los viernes")
  return "managed-friday-v1"
}
export function oauthModeMatches(livemode: boolean, testMode: boolean) { return livemode === !testMode }
export function settlementWindow(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/Mexico_City", year: "numeric", month: "2-digit", day: "2-digit", weekday: "short" }).formatToParts(now)
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find(p=>p.type===type)!.value
  return { isFriday: part("weekday") === "Fri", date: `${part("year")}-${part("month")}-${part("day")}` }
}
