CREATE TABLE "family_ask_tokens" (
    "id" TEXT NOT NULL,
    "askId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "accessVersion" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "family_ask_tokens_pkey" PRIMARY KEY ("id")
);

INSERT INTO "family_ask_tokens" ("id", "askId", "tokenHash", "accessVersion", "createdAt")
SELECT "id", "id", "tokenHash", "accessVersion", "createdAt" FROM "family_asks";

CREATE UNIQUE INDEX "family_ask_tokens_tokenHash_key" ON "family_ask_tokens"("tokenHash");

CREATE INDEX "family_ask_tokens_askId_idx" ON "family_ask_tokens"("askId");

ALTER TABLE "family_ask_tokens" ADD CONSTRAINT "family_ask_tokens_askId_fkey" FOREIGN KEY ("askId") REFERENCES "family_asks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

DROP INDEX "family_asks_tokenHash_key";

ALTER TABLE "family_asks" DROP COLUMN "tokenHash",
DROP COLUMN "accessVersion";
