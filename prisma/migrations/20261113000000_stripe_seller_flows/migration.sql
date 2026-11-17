-- Generated with `prisma migrate diff` (Prisma naming conventions) plus CHECK constraints.

-- AlterTable
ALTER TABLE "stores" ADD COLUMN     "stripeManagedAcceptedAt" TIMESTAMP(3),
ADD COLUMN     "stripeManagedTermsVersion" TEXT,
ADD COLUMN     "stripePaymentsEnabled" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "stripeSettlementMode" TEXT NOT NULL DEFAULT 'LEGACY';

ALTER TABLE "stores" ADD CONSTRAINT "stores_stripeSettlementMode_check" CHECK ("stripeSettlementMode" IN ('LEGACY', 'MANAGED', 'OWN'));

-- CreateTable
CREATE TABLE "StripeConnectAttempt" (
    "id" TEXT NOT NULL,
    "stateHash" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "testMode" BOOLEAN NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StripeConnectAttempt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StripeSellerPayout" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "stripeAccountId" TEXT NOT NULL,
    "settlementDate" TEXT NOT NULL,
    "amountCents" INTEGER NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'mxn',
    "status" TEXT NOT NULL DEFAULT 'REQUESTED',
    "attempt" INTEGER NOT NULL DEFAULT 1,
    "stripePayoutId" TEXT,
    "requestedBy" TEXT NOT NULL,
    "testMode" BOOLEAN NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StripeSellerPayout_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "StripeSellerPayout_amountCents_check" CHECK ("amountCents" > 0),
    CONSTRAINT "StripeSellerPayout_attempt_check" CHECK ("attempt" > 0)
);

-- CreateIndex
CREATE UNIQUE INDEX "StripeConnectAttempt_stateHash_key" ON "StripeConnectAttempt"("stateHash");

-- CreateIndex
CREATE UNIQUE INDEX "StripeSellerPayout_stripePayoutId_key" ON "StripeSellerPayout"("stripePayoutId");

-- CreateIndex
CREATE INDEX "StripeSellerPayout_storeId_createdAt_idx" ON "StripeSellerPayout"("storeId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "StripeSellerPayout_stripeAccountId_settlementDate_key" ON "StripeSellerPayout"("stripeAccountId", "settlementDate");

-- AddForeignKey
ALTER TABLE "StripeConnectAttempt" ADD CONSTRAINT "StripeConnectAttempt_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "stores"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StripeSellerPayout" ADD CONSTRAINT "StripeSellerPayout_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "stores"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
