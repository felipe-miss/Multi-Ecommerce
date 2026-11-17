import { requireAdmin } from "@/lib/admin-auth"
import { db } from "@/lib/db"
import { StripeSettlementCard } from "@/components/admin/stripe-settlement-card"

export default async function SettlementsPage() {
  await requireAdmin()
  const stores=await db.store.findMany({where:{stripeSettlementMode:'MANAGED',stripeAccountId:{not:null}},select:{id:true,name:true},orderBy:{name:'asc'}})
  return <div className="space-y-6"><h1 className="text-2xl font-bold">Liquidaciones de vendedores</h1><p>Revisa el saldo disponible y autoriza las liquidaciones de cobro administrado los viernes. Las cuentas propias gestionan sus depósitos en Stripe.</p>{stores.length?<div className="grid gap-5 lg:grid-cols-2">{stores.map(store=><StripeSettlementCard key={store.id} storeId={store.id} name={store.name}/>)}</div>:<p>Aún no hay tiendas con cobro administrado.</p>}</div>
}
