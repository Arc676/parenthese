CREATE TABLE "family_asks" (
    "id" TEXT NOT NULL,
    "treeId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "recipientPersonId" TEXT,
    "askerPersonId" TEXT,
    "aboutPersonIds" TEXT[],
    "accessVersion" TIMESTAMP(3) NOT NULL,
    "createdByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "family_asks_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "family_asks_tokenHash_key" ON "family_asks"("tokenHash");

CREATE INDEX "family_asks_treeId_idx" ON "family_asks"("treeId");

ALTER TABLE "family_asks" ADD CONSTRAINT "family_asks_treeId_fkey" FOREIGN KEY ("treeId") REFERENCES "trees"("id") ON DELETE CASCADE ON UPDATE CASCADE;
