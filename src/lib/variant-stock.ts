import type { Prisma } from "@prisma/client"
import { adjustVariantQuantities, type ProductVariantSelection } from "@/lib/product-variants"

type Tx = Prisma.TransactionClient

function readSelection(input: unknown): ProductVariantSelection[] {
  if (!Array.isArray(input)) return []
  return input.filter((entry): entry is ProductVariantSelection =>
    Boolean(entry) && typeof entry === "object" && typeof (entry as ProductVariantSelection).name === "string" && typeof (entry as ProductVariantSelection).value === "string"
  )
}

/**
 * Keeps per-variant quantities in step with product.stock. The row lock serializes the JSON
 * read-modify-write, so two buyers cannot both take the last unit of the same variant.
 * Returns false when a sale exceeds the variant's remaining quantity.
 */
export async function changeVariantStock(tx: Tx, productId: string, selection: unknown, delta: number) {
  await tx.$queryRaw`SELECT id FROM products WHERE id = ${productId} FOR UPDATE`
  const product = await tx.product.findUnique({ where: { id: productId }, select: { manageStock: true, variantOptions: true } })
  if (!product?.manageStock) return true
  const result = adjustVariantQuantities(product.variantOptions, readSelection(selection), delta)
  if (!result) return false
  if (result.changed) {
    await tx.product.update({ where: { id: productId }, data: { variantOptions: result.options as unknown as Prisma.InputJsonValue } })
  }
  return true
}

export function snapshotSelection(productSnapshot: unknown) {
  return readSelection((productSnapshot as { selectedOptions?: unknown } | null)?.selectedOptions)
}
