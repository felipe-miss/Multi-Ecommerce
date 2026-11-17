"use client"
import { useState } from "react"
import { Button } from "@/components/ui/button"
import { formatPrice } from "@/lib/utils"

type HistoryItem = {id:string;amountCents:number;status:string;settlementDate:string;stripePayoutId:string|null;attempt:number}
type Balance = {availableCents:number;payableCents:number;reserveBps:number;pendingCents:number;testMode:boolean;window:{isFriday:boolean;date:string};history:HistoryItem[]}
const labels: Record<string,string> = {REQUESTED:'Confirmación pendiente',pending:'En proceso',in_transit:'En tránsito',paid:'Depositada',failed:'Fallida',canceled:'Cancelada'}
const RETRYABLE = ['failed','canceled']

export function StripeSettlementCard({storeId,name}:{storeId:string;name:string}) {
  const [balance,setBalance]=useState<Balance|null>(null)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [confirm,setConfirm]=useState(false)

  const today=balance?.history.find(h=>h.settlementDate===balance.window.date)
  // REQUESTED without payout id: an uncertain response; retry the same stored amount.
  const pendingRetry=Boolean(today && !today.stripePayoutId)
  // Failed/canceled payout: may be re-sent this Friday with the current payable amount.
  const failedRetry=Boolean(today?.stripePayoutId && RETRYABLE.includes(today.status))
  const amountToSend=pendingRetry ? today!.amountCents : balance?.payableCents ?? 0

  async function load() {
    setBusy(true);setError('');setConfirm(false)
    try {const r=await fetch(`/api/admin/stores/${storeId}/stripe-payout`);const d=await r.json();if(!r.ok)throw new Error(d.message);setBalance(d)}catch(e){setBalance(null);setError(e instanceof Error?e.message:'No hay conexión. Reintenta.')}finally{setBusy(false)}
  }
  async function pay() {
    if(!balance)return
    setBusy(true);setError('')
    try {const r=await fetch(`/api/admin/stores/${storeId}/stripe-payout`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({confirmed:true,expectedAmountCents:amountToSend})});const d=await r.json();if(!r.ok)throw new Error(d.message);await load()}catch(e){setError(e instanceof Error?e.message:'No hay conexión. Consulta el estado antes de reintentar.')}finally{setBusy(false);setConfirm(false)}
  }

  const canStart = !today?.stripePayoutId || failedRetry
  const buttonLabel = pendingRetry ? 'Consultar y reintentar confirmación' : failedRetry ? 'Reintentar liquidación fallida' : 'Revisar liquidación del viernes'

  return <section className="space-y-3 rounded-xl border bg-card p-5"><h2 className="text-lg font-semibold">{name}</h2><Button type="button" variant="outline" disabled={busy} onClick={load}>{busy?'Consultando…':'Consultar saldo y estado'}</Button>{error&&<p role="alert" className="text-sm text-destructive">{error}</p>}{balance&&<>
    <p className="text-sm">{balance.testMode?'Entorno TEST. Sin dinero real.':'Liquidación bancaria en MXN.'}</p>
    <p>Disponible: <strong className={balance.availableCents<0?'text-destructive':undefined}>{formatPrice(balance.availableCents/100)}</strong></p>
    {balance.availableCents<0&&<p role="status" className="text-sm text-destructive">Saldo negativo por reembolsos o disputas posteriores a una liquidación. Se compensa con las siguientes ventas; no hay nada que liquidar.</p>}
    {balance.reserveBps>0&&balance.availableCents>0&&<p className="text-sm">Reserva para reembolsos ({balance.reserveBps/100}%): {formatPrice((balance.availableCents-balance.payableCents)/100)}. A liquidar: <strong>{formatPrice(balance.payableCents/100)}</strong></p>}
    <p className="text-sm">Pendiente de disponibilidad: {formatPrice(balance.pendingCents/100)}</p>
    <p className="text-sm text-muted-foreground">La comisión del plan ya se descontó al cobrar. No se descuenta otra vez. La llegada al banco depende de Stripe y la institución receptora.</p>
    {!balance.window.isFriday&&<p role="status">Las liquidaciones se autorizan los viernes, hora de Ciudad de México.</p>}
    {today?.stripePayoutId&&<p role="status">Liquidación de este viernes: {labels[today.status]??today.status}{today.attempt>1?` (intento ${today.attempt})`:''}.</p>}
    {canStart&&<>
      {confirm?<div className="space-y-3 rounded-lg border p-3"><p>Autorizar {formatPrice(amountToSend/100)} a {name}. {balance.testMode?'Esta es una prueba.':'Se enviará al banco registrado del vendedor.'}</p><div className="flex flex-wrap gap-3"><Button type="button" disabled={busy} onClick={pay}>Confirmar liquidación</Button><Button type="button" variant="outline" disabled={busy} onClick={()=>setConfirm(false)}>Cancelar</Button></div></div>:<Button type="button" disabled={busy||!balance.window.isFriday||amountToSend<=0} onClick={()=>setConfirm(true)}>{buttonLabel}</Button>}
    </>}
    {balance.history.length>0&&<ul className="space-y-1 border-t pt-3 text-sm">{balance.history.map(h=><li key={h.id}>{h.settlementDate}: {formatPrice(h.amountCents/100)} · {labels[h.status]??h.status}</li>)}</ul>}
  </>}</section>
}
