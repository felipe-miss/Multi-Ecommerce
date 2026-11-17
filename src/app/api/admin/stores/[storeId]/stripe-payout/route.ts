import { NextResponse } from "next/server"
import { z } from "zod"
import { auth } from "@/lib/auth"
import { db } from "@/lib/db"
import { stripe } from "@/lib/stripe"
import { isStripeTestMode } from "@/lib/stripe-test-mode"
import { settlementWindow, isManagedStripeAccount } from "@/lib/stripe-connect-policy"
import { requestManagedPayout, payableAmount, settlementReserveBps, type SettlementGateway } from "@/lib/stripe-settlement"
import { stripeRequestAllowed } from "@/lib/stripe-connect"

type Context = { params: Promise<{ storeId: string }> }
async function admin() { const s=await auth(); return s?.user?.globalRole === 'PLATFORM_ADMIN' ? s.user.id : null }
async function findStore(id: string) { return db.store.findUnique({where:{id},select:{id:true,name:true,stripeAccountId:true,stripeSettlementMode:true,stripeManagedAcceptedAt:true}}) }
async function verifyAccount(accountId: string,storeId: string) {
  const account=await stripe.accounts.retrieve(accountId)
  if(!isManagedStripeAccount(account) || account.metadata?.storeId!==storeId || !account.payouts_enabled || account.settings?.payouts?.schedule?.interval!=='manual') throw new Error('La cuenta administrada no está lista para liquidar')
}
const availableMxn = (balance: { available: {currency:string;amount:number}[] }) => balance.available.find(b=>b.currency==='mxn')?.amount ?? 0
const gateway: SettlementGateway = {
  async existing(stripeAccountId,settlementDate) { return db.stripeSellerPayout.findUnique({where:{stripeAccountId_settlementDate:{stripeAccountId,settlementDate}}}) },
  verifyAccount,
  async balance(accountId) { return availableMxn(await stripe.balance.retrieve({}, {stripeAccount:accountId})) },
  async reserve(input) {
    return db.stripeSellerPayout.upsert({where:{stripeAccountId_settlementDate:{stripeAccountId:input.accountId,settlementDate:input.date}},update:{},create:{storeId:input.storeId,stripeAccountId:input.accountId,settlementDate:input.date,amountCents:input.amountCents,requestedBy:input.actor,testMode:isStripeTestMode()}})
  },
  async restart(id,input) {
    // Only the admin that wins this compare-and-set reopens the failed payout.
    const reopened=await db.stripeSellerPayout.updateMany({where:{id,attempt:input.previousAttempt,status:{in:['failed','canceled']}},data:{stripePayoutId:null,status:'REQUESTED',amountCents:input.amountCents,requestedBy:input.actor,attempt:{increment:1}}})
    return reopened.count ? db.stripeSellerPayout.findUniqueOrThrow({where:{id}}) : null
  },
  async pay(input) {
    const payout=await stripe.payouts.create({amount:input.amountCents,currency:'mxn',method:'standard',metadata:{sellerPayoutId:input.recordId,sellerPayoutAttempt:String(input.attempt),storeId:input.storeId}}, {stripeAccount:input.accountId,idempotencyKey:input.idempotencyKey})
    if(payout.livemode===isStripeTestMode()) throw new Error('Modo de liquidación incompatible')
    return payout
  },
  async save(id,payout) {
    await db.stripeSellerPayout.updateMany({where:{id,stripePayoutId:null},data:{stripePayoutId:payout.id,status:payout.status}})
    return db.stripeSellerPayout.findUniqueOrThrow({where:{id}})
  },
}
// Webhooks can be lost or arrive late: refresh payouts that are not final straight from Stripe.
const OPEN_PAYOUT_STATUSES=['pending','in_transit']
async function reconcileOpenPayouts(storeId: string,stripeAccountId: string) {
  const open=await db.stripeSellerPayout.findMany({where:{storeId,stripeAccountId,status:{in:OPEN_PAYOUT_STATUSES},stripePayoutId:{not:null}},select:{id:true,stripePayoutId:true,status:true},take:12})
  await Promise.all(open.map(async record=>{
    try {
      const current=await stripe.payouts.retrieve(record.stripePayoutId!,{}, {stripeAccount:stripeAccountId})
      if(current.status!==record.status) await db.stripeSellerPayout.update({where:{id:record.id},data:{status:current.status}})
    } catch { /* keep the stored status; next refresh retries */ }
  }))
}
export async function GET(_req: Request,{params}:Context) {
  if(!await admin()) return NextResponse.json({message:'Acceso denegado'},{status:403})
  const store=await findStore((await params).storeId)
  if(!store || store.stripeSettlementMode!=='MANAGED' || !store.stripeAccountId) return NextResponse.json({message:'La tienda no usa cobro administrado'},{status:409})
  try {
    await verifyAccount(store.stripeAccountId,store.id)
    await reconcileOpenPayouts(store.id,store.stripeAccountId)
    const [balance,history]=await Promise.all([stripe.balance.retrieve({}, {stripeAccount:store.stripeAccountId}),db.stripeSellerPayout.findMany({where:{storeId:store.id},orderBy:{createdAt:'desc'},take:12,select:{id:true,amountCents:true,status:true,settlementDate:true,stripePayoutId:true,attempt:true}})])
    const availableCents=availableMxn(balance)
    const reserveBps=settlementReserveBps()
    return NextResponse.json({availableCents,payableCents:payableAmount(availableCents,reserveBps),reserveBps,pendingCents:balance.pending.find(b=>b.currency==='mxn')?.amount??0,window:settlementWindow(),testMode:isStripeTestMode(),history})
  } catch { return NextResponse.json({message:'No pudimos consultar el saldo. Revisa que Stripe haya verificado identidad y banco.'},{status:502}) }
}
export async function POST(req: Request,{params}:Context) {
  if (!stripeRequestAllowed(req)) return NextResponse.json({ message: "Origen no permitido" }, { status: 403 })
  const actor=await admin()
  if(!actor) return NextResponse.json({message:'Acceso denegado'},{status:403})
  const body=z.object({expectedAmountCents:z.number().int().positive(),confirmed:z.literal(true)}).safeParse(await req.json().catch(()=>null))
  if(!body.success) return NextResponse.json({message:'Confirma el importe de la liquidación'},{status:422})
  const store=await findStore((await params).storeId)
  if(!store) return NextResponse.json({message:'Tienda no encontrada'},{status:404})
  try {
    const payout=await requestManagedPayout(store,actor,body.data.expectedAmountCents,new Date(),gateway,settlementReserveBps())
    return NextResponse.json({id:payout.id,stripePayoutId:payout.stripePayoutId,status:payout.status,amountCents:payout.amountCents})
  } catch(error) {
    const message=error instanceof Error ? error.message : ''
    const known=['viernes','administrado','aceptación','saldo cambió','saldo disponible','no está lista','reintentó'].some(term=>message.includes(term))
    return NextResponse.json({message:known?message:'No se pudo confirmar la liquidación. Consulta el estado y reintenta; se conserva el mismo intento.'},{status:known?409:502})
  }
}
