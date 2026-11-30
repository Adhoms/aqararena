-- CreateEnum
CREATE TYPE "ClientStage" AS ENUM ('NEW', 'CONTACTED', 'NEGOTIATING', 'WON', 'LOST');

-- CreateEnum
CREATE TYPE "ClientActivityKind" AS ENUM ('OFFER', 'HOLD', 'COMPARISON', 'NOTE', 'STAGE', 'TRANSFER');

-- AlterTable
ALTER TABLE "SalesOffer" ADD COLUMN     "clientId" TEXT;

-- AlterTable
ALTER TABLE "UnitHold" ADD COLUMN     "clientId" TEXT,
ADD COLUMN     "convertedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "Client" (
    "id" TEXT NOT NULL,
    "developerId" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "phone" VARCHAR(40),
    "phoneKey" VARCHAR(20),
    "email" VARCHAR(200),
    "stage" "ClientStage" NOT NULL DEFAULT 'NEW',
    "nextFollowUpAt" TIMESTAMP(3),
    "notes" VARCHAR(2000),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Client_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ClientActivity" (
    "id" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "salesAccountId" TEXT NOT NULL,
    "kind" "ClientActivityKind" NOT NULL,
    "refId" TEXT,
    "text" VARCHAR(2000) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ClientActivity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Comparison" (
    "id" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "developerId" TEXT NOT NULL,
    "salesAccountId" TEXT NOT NULL,
    "clientId" TEXT,
    "unitIds" TEXT[],
    "snapshot" JSONB NOT NULL,
    "sharedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Comparison_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Client_developerId_ownerId_stage_idx" ON "Client"("developerId", "ownerId", "stage");

-- CreateIndex
CREATE INDEX "Client_developerId_nextFollowUpAt_idx" ON "Client"("developerId", "nextFollowUpAt");

-- CreateIndex
CREATE INDEX "Client_ownerId_nextFollowUpAt_idx" ON "Client"("ownerId", "nextFollowUpAt");

-- CreateIndex
CREATE INDEX "ClientActivity_clientId_createdAt_idx" ON "ClientActivity"("clientId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Comparison_token_key" ON "Comparison"("token");

-- CreateIndex
CREATE INDEX "Comparison_salesAccountId_createdAt_idx" ON "Comparison"("salesAccountId", "createdAt");

-- CreateIndex
CREATE INDEX "Comparison_developerId_idx" ON "Comparison"("developerId");

-- CreateIndex
CREATE INDEX "Comparison_clientId_idx" ON "Comparison"("clientId");

-- CreateIndex
CREATE INDEX "SalesOffer_clientId_idx" ON "SalesOffer"("clientId");

-- CreateIndex
CREATE INDEX "UnitHold_clientId_idx" ON "UnitHold"("clientId");

-- AddForeignKey
ALTER TABLE "UnitHold" ADD CONSTRAINT "UnitHold_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesOffer" ADD CONSTRAINT "SalesOffer_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Client" ADD CONSTRAINT "Client_developerId_fkey" FOREIGN KEY ("developerId") REFERENCES "Developer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Client" ADD CONSTRAINT "Client_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "SalesAccount"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClientActivity" ADD CONSTRAINT "ClientActivity_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClientActivity" ADD CONSTRAINT "ClientActivity_salesAccountId_fkey" FOREIGN KEY ("salesAccountId") REFERENCES "SalesAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Comparison" ADD CONSTRAINT "Comparison_developerId_fkey" FOREIGN KEY ("developerId") REFERENCES "Developer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Comparison" ADD CONSTRAINT "Comparison_salesAccountId_fkey" FOREIGN KEY ("salesAccountId") REFERENCES "SalesAccount"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Comparison" ADD CONSTRAINT "Comparison_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- One client per phone within a developer (decision 2 of phase 4). A partial unique index, written by
-- hand like "UnitHold_unitId_active_key": Prisma's schema can't describe it and Prisma 7.10 ignores it
-- when diffing, so `prisma migrate dev` won't drop it. Never remove it. Clients without a phone don't
-- take part. src/lib/sales/hold-errors.ts isClientPhoneClash reads its name.
CREATE UNIQUE INDEX "Client_developerId_phoneKey_key" ON "Client"("developerId", "phoneKey") WHERE "phoneKey" IS NOT NULL;

-- A comparison has 2 to 4 units (src/lib/sales/comparison.ts COMPARE_MIN / COMPARE_MAX). The column is nullable
-- (Prisma makes list columns so) and a CHECK lets NULL through, so NULL is refused explicitly. Never drop it.
ALTER TABLE "Comparison" ADD CONSTRAINT "Comparison_units_count" CHECK ("unitIds" IS NOT NULL AND cardinality("unitIds") BETWEEN 2 AND 4);

-- Holds confirmed before this migration: their last change was the confirmation.
UPDATE "UnitHold" SET "convertedAt" = "updatedAt" WHERE "status" = 'CONVERTED';
