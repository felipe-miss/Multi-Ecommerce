export type RatingCounts = { 1: number; 2: number; 3: number; 4: number; 5: number }

export type RatingSummary = {
  average: number
  total: number
  counts: RatingCounts
}

export function summarizeRatings(ratings: number[]): RatingSummary {
  const counts: RatingCounts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }
  const validRatings = ratings.filter((rating): rating is 1 | 2 | 3 | 4 | 5 => rating >= 1 && rating <= 5 && Number.isInteger(rating))

  for (const rating of validRatings) counts[rating] += 1

  const total = validRatings.length
  const average = total === 0 ? 0 : Math.round((validRatings.reduce((sum, rating) => sum + rating, 0) / total) * 10) / 10

  return { average, total, counts }
}

export function ratingLabel(rating: number): string {
  return `${rating} de 5 estrellas`
}
