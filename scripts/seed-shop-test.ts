import { config } from "dotenv"
import { db } from "../src/lib/db"
import { PLAN_CATALOG } from "../src/lib/plan-catalog"
import { launchPrice } from "../src/lib/launch-promo"

config({ path: ".env.local", quiet: true })
async function main() {
  const url = new URL(process.env.STRIPE_TEST_DATABASE_URL ?? "postgres://invalid")
  if (process.env.STRIPE_MODE !== "test" || url.hostname !== "localhost" || url.pathname !== "/shop_aionsite_test") throw new Error("Solo base local TEST")
  for (const entry of PLAN_CATALOG) {
    // Match the original plans verified read-only, without touching the real database.
    const original = { ...entry, stripePriceId: null, commissionRate: entry.slug === "business" ? 0.01 : entry.commissionRate }
    await db.plan.upsert({ where: { slug: original.slug }, update: original, create: original })
    await db.plan.upsert({ where: { slug: `${original.slug}-promo` }, update: { ...original, name: `${original.name} Promo`, slug: `${original.slug}-promo`, priceMonthly: launchPrice(original.priceMonthly) }, create: {
      ...original, slug: `${original.slug}-promo`, name: `${original.name} Promo`, priceMonthly: launchPrice(original.priceMonthly),
    } })
  }
  const city = await db.city.upsert({ where: { slug: "ciudad-del-carmen-test" }, update: {}, create: { name: "Ciudad del Carmen", slug: "ciudad-del-carmen-test", state: "Campeche" } })
  const category = await db.category.upsert({ where: { slug: "manualidades-test" }, update: {}, create: { name: "Manualidades TEST", slug: "manualidades-test" } })
  const store = await db.store.upsert({ where: { slug: "isla-papel" }, update: {}, create: {
    name: "ISLA PAPEL", slug: "isla-papel", description: "Datos sintéticos para pruebas locales. No es la tienda real.", cityId: city.id,
    address: "Dirección de prueba", cashOnDeliveryEnabled: true, transferEnabled: true,
    transferAccountName: "CUENTA DE PRUEBA", transferAccountNumber: "000000000000000000", transferBank: "BANCO TEST",
  } })
  const plan = await db.plan.findUniqueOrThrow({ where: { slug: "starter" } })
  await db.storeSubscription.upsert({ where: { storeId: store.id }, update: {}, create: { storeId: store.id, planId: plan.id, status: "ACTIVE" } })
  await db.product.upsert({ where: { storeId_slug: { storeId: store.id, slug: "foamy-diamantado" } }, update: {}, create: {
    storeId: store.id, categoryId: category.id, name: "FOAMY DIAMANTADO", slug: "foamy-diamantado",
    description: "Producto sintético TEST; precio de muestra, sin modificar datos del vendedor.", price: 10, stock: 100,
    images: [], tags: [], status: "ACTIVE", variantOptions: [{ name: "Color", values: [{ value: "Verde", quantity: 100 }] }],
  } })
  console.log("Fixtures locales preparados: 8 planes, ISLA PAPEL, FOAMY DIAMANTADO / Verde (10 MXN sintéticos).")
}
main().finally(() => db.$disconnect()).catch(error => { console.error(error.message); process.exitCode = 1 })
