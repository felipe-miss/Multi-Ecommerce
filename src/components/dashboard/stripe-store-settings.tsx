"use client"
import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"

type Props={storeSlug:string;isOwner:boolean;enabled:boolean;connected:boolean;onboarded:boolean;mode:string;commissionRate:number}
export function StripeStoreSettings(props:Props) {
  const router=useRouter()
  const [enabled,setEnabled]=useState(props.enabled)
  const [accepted,setAccepted]=useState(false)
  const [busy,setBusy]=useState(false)
  const [message,setMessage]=useState('')
  useEffect(()=>{
    const status=new URLSearchParams(window.location.search).get('stripe')
    if(!status)return
    const messages:Record<string,string>={cancelled:'Cancelaste la conexión. Puedes intentarlo otra vez.',failed:'No se completó la conexión. Revisa tu cuenta y vuelve a intentarlo.',conflict:'La conexión cambió durante el alta. Contacta a soporte.'}
    if(messages[status]) {const frame=requestAnimationFrame(()=>setMessage(messages[status]));return()=>cancelAnimationFrame(frame)}
    let active=true
    fetch(`/api/stores/${props.storeSlug}/stripe/onboarding`).then(async r=>{const d=await r.json();if(!r.ok)throw new Error(d.message);if(active){setMessage(d.onboarded?'Cuenta verificada para recibir pagos.':'Stripe todavía necesita verificar tus datos.');const url=new URL(window.location.href);url.searchParams.delete('stripe');window.history.replaceState(null,'',url);router.refresh()}}).catch(()=>{if(active)setMessage('No pudimos actualizar la conexión. Pulsa Consultar estado.')})
    return()=>{active=false}
  },[props.storeSlug,router])
  async function request(path:string,body?:object,method='POST') {
    const previousEnabled=enabled
    if(path==='preferences' && typeof (body as {enabled?:boolean})?.enabled==='boolean')setEnabled((body as {enabled:boolean}).enabled)
    setBusy(true);setMessage('')
    try {
      const r=await fetch(`/api/stores/${props.storeSlug}/stripe/${path}`,{method,headers:{'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});const d=await r.json();if(!r.ok)throw new Error(d.message??'No se pudo guardar. Reintenta.')
      if(d.url){window.location.assign(d.url);return}
      if(typeof d.enabled==='boolean')setEnabled(d.enabled)
      setMessage(path==='preferences'?(d.enabled?'Tarjeta habilitada cuando la cuenta esté verificada.':'Tarjeta oculta para compradores.'):(d.onboarded?'Cuenta verificada para recibir pagos.':'Stripe todavía necesita verificar tus datos.'))
      router.refresh()
    } catch(e){if(path==='preferences')setEnabled(previousEnabled);setMessage(e instanceof Error?e.message:'No hay conexión. Reintenta.')}finally{setBusy(false)}
  }
  return <Card><CardHeader><CardTitle className="text-base">Cobros con tarjeta</CardTitle></CardHeader><CardContent className="space-y-5">
    <label className="flex min-h-11 cursor-pointer items-center gap-3"><input type="checkbox" checked={enabled} disabled={!props.isOwner||busy} onChange={e=>void request('preferences',{enabled:e.target.checked},'PATCH')} className="h-5 w-5"/><span>Mostrar pago con tarjeta en mi tienda</span></label>
    <p className="text-sm">Comisión del plan: {(props.commissionRate*100).toLocaleString('es-MX',{maximumFractionDigits:2})}% por venta directa pagada en la página. Se descuenta al cobrar, en cualquiera de las dos opciones.</p>
    <section className="space-y-3 rounded-lg border p-4"><h3 className="font-semibold">Cobro administrado por AionSite</h3><p className="text-sm">Acepta la configuración de AionSite y completa tu identidad y cuenta bancaria en Stripe. AionSite revisa y autoriza el saldo disponible los viernes, hora de Ciudad de México.</p>
      <p className="text-sm text-muted-foreground">El saldo pendiente pasa al siguiente corte cuando Stripe lo libere. Reembolsos y disputas pueden reducirlo. La fecha de llegada al banco depende de Stripe y tu banco. No se cobra nuevamente la comisión al liquidar.</p>
      <label className="flex items-start gap-3 text-sm"><input type="checkbox" checked={accepted} onChange={e=>setAccepted(e.target.checked)} disabled={!props.isOwner||busy||props.mode==='OWN'} className="mt-1 h-5 w-5 shrink-0"/><span>Acepto la comisión de mi plan y que AionSite autorice mis liquidaciones de saldo disponible los viernes.</span></label>
      <Button type="button" className="min-h-11 whitespace-normal" disabled={!props.isOwner||busy||!accepted||props.mode==='OWN'} onClick={()=>void request('onboarding',{accepted:true})}>{busy?'Procesando…':props.mode==='MANAGED'?'Completar datos de cobro administrado':'Aceptar y configurar cobro administrado'}</Button>
    </section>
    <section className="space-y-3 rounded-lg border p-4"><h3 className="font-semibold">Usar mi cuenta de Stripe</h3><p className="text-sm">Autoriza tu cuenta existente en Stripe. Conservas su administración y calendario de depósitos; AionSite descuenta la comisión del plan en cada compra.</p><Button type="button" variant="outline" className="min-h-11 whitespace-normal" disabled={!props.isOwner||busy||(props.connected&&props.mode!=='OWN')} onClick={()=>void request('oauth')}>{props.mode==='OWN'?'Volver a autorizar mi cuenta':'Conectar mi cuenta de Stripe'}</Button></section>
    {props.connected&&<p className="text-sm">Conexión: {props.mode==='OWN'?'Cuenta propia':props.mode==='MANAGED'?'Administrada por AionSite':'Conexión anterior'}. {props.onboarded?'Stripe verificado.':'Verificación pendiente.'} Para cambiar de modalidad con saldo o pedidos, contacta a soporte.</p>}
    <Button type="button" variant="ghost" disabled={!props.isOwner||busy||!props.connected} onClick={()=>void request('onboarding',undefined,'GET')}>Consultar estado</Button>
    {message&&<p role="status" className="text-sm break-words">{message}</p>}
  </CardContent></Card>
}
