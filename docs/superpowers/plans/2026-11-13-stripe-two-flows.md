# Stripe seller flows Implementation Plan

Goal: support managed settlement and existing seller Stripe accounts, with an owner-controlled card visibility setting.

Architecture: preserve destination charges and the plan commission for both modes. MANAGED uses Express onboarding, explicit consent, manual bank payouts authorized by the platform administrator on Fridays in America/Mexico_City. OWN uses Standard OAuth and leaves that account's bank payout schedule with its owner. LEGACY preserves existing connections without silently changing their schedule. Seller identity/bank verification remains mandatory. Money stays within Stripe connected balances, not an untracked personal bank pool. Available balance is after the platform commission already deducted at checkout; it is never charged again during settlement. Stripe fees, refunds, disputes and pending settlement can affect availability; bank arrival is not promised for Friday.

Tasks:
- [ ] Add pure policy tests for disabled cards in TEST/LIVE, consent, OAuth modes and Friday boundaries; implement shared policy.
- [ ] Add store configuration, one-use OAuth attempts and auditable idempotent payout records via additive migration. Regenerate client locally.
- [ ] Implement owner-only managed onboarding, OAuth start/callback, preferences and readiness refresh. Never change an existing account's ownership/mode silently. Validate return state, owner, expiry and TEST/LIVE consistency.
- [ ] Implement admin settlement balance/confirmation endpoint and screen; one account/week payout, stable Stripe idempotency key, confirmation against expected available amount, webhook status synchronization. Retry uncertain responses against the same record.
- [ ] Connect seller settings, checkout visibility enforcement (including server), and admin navigation. Test mock integrations and real isolated sandbox capabilities where credentials permit; run typecheck, lint and tests, inspect desktop/mobile.

No deployment, LIVE onboarding, LIVE payouts or production migrations in this task. OAuth requires the platform's matching TEST/LIVE Connect client ID and registered callback URL. Missing external configuration must be reported honestly.
