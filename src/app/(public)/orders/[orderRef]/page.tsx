import { redirect } from "next/navigation"
import { normalizePublicOrderRef } from "@/lib/public-orders"

type Params = { orderRef: string }

export default async function PublicOrderRefPage({
  params,
  searchParams,
}: {
  params: Promise<Params>
  searchParams: Promise<{ t?: string }>
}) {
  const [{ orderRef }, { t }] = await Promise.all([params, searchParams])
  const lookupId = normalizePublicOrderRef(orderRef)
  if (!lookupId) redirect("/orders")
  const query = new URLSearchParams({ id: lookupId })
  if (t) query.set("t", t)
  redirect(`/orders?${query}`)
}
