type Env = Record<string, string | undefined>

/**
 * Stripe signs platform events and Connect events (payouts, account.updated and
 * deauthorizations from connected accounts) with different endpoint secrets.
 * Accept both so that seller events are not rejected in production.
 */
export function stripeWebhookSecrets(env: Env = process.env) {
  const test = env.STRIPE_MODE === "test"
  const candidates = test
    ? [env.STRIPE_TEST_WEBHOOK_SECRET, env.STRIPE_TEST_CONNECT_WEBHOOK_SECRET]
    : [env.STRIPE_WEBHOOK_SECRET, env.STRIPE_CONNECT_WEBHOOK_SECRET]
  return [...new Set(candidates.filter((s): s is string => Boolean(s?.startsWith("whsec_") && !s.endsWith("..."))))]
}

export function constructWithAnySecret<T>(secrets: string[], construct: (secret: string) => T): T {
  let lastError: unknown = new Error("Webhook no configurado")
  for (const secret of secrets) {
    try { return construct(secret) } catch (error) { lastError = error }
  }
  throw lastError
}
