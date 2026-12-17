ALTER TABLE "family_asks" ADD COLUMN "parentAskId" TEXT;

CREATE INDEX "family_asks_parentAskId_idx" ON "family_asks"("parentAskId");

ALTER TABLE "family_asks" ADD CONSTRAINT "family_asks_parentAskId_fkey" FOREIGN KEY ("parentAskId") REFERENCES "family_asks"("id") ON DELETE CASCADE ON UPDATE CASCADE;
