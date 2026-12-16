/** `comparePrice` is the previous, higher price. Anything else is not a discount. */
export function getDiscountPercent(price: number, comparePrice?: number | null) {
  if (!comparePrice || !(comparePrice > price)) return null
  return Math.max(1, Math.floor(((comparePrice - price) / comparePrice) * 100))
}
