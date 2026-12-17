ALTER TABLE "contribution_sessions" ADD COLUMN "askId" TEXT;

CREATE INDEX "contribution_sessions_askId_idx" ON "contribution_sessions"("askId");

ALTER TABLE "contribution_sessions" ADD CONSTRAINT "contribution_sessions_askId_fkey" FOREIGN KEY ("askId") REFERENCES "family_asks"("id") ON DELETE SET NULL ON UPDATE CASCADE;
