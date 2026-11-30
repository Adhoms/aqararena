-- Notices to salespeople, and whether the important ones are emailed too.
CREATE TYPE "SalesNoticeKind" AS ENUM ('OFFER_PENDING', 'OFFER_APPROVED', 'OFFER_REJECTED', 'OFFER_CANCELLED', 'HOLD_ENDED', 'CLIENT_RECEIVED');

ALTER TABLE "SalesAccount" ADD COLUMN "emailNotices" BOOLEAN NOT NULL DEFAULT true;

CREATE TABLE "SalesNotice" (
    "id" TEXT NOT NULL,
    "salesAccountId" TEXT NOT NULL,
    "kind" "SalesNoticeKind" NOT NULL,
    "refId" TEXT,
    "text" VARCHAR(500) NOT NULL,
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SalesNotice_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "SalesNotice_salesAccountId_readAt_idx" ON "SalesNotice"("salesAccountId", "readAt");
CREATE INDEX "SalesNotice_salesAccountId_createdAt_idx" ON "SalesNotice"("salesAccountId", "createdAt");
CREATE INDEX "SalesNotice_refId_idx" ON "SalesNotice"("refId");

ALTER TABLE "SalesNotice" ADD CONSTRAINT "SalesNotice_salesAccountId_fkey" FOREIGN KEY ("salesAccountId") REFERENCES "SalesAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;
