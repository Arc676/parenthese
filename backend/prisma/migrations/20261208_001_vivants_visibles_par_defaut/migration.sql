-- Un gestionnaire qui a répondu à la question (livingAskedAt) garde son choix ; les autres arbres reviennent en entier.
ALTER TABLE "tree_settings" ALTER COLUMN "livingDiscreet" SET DEFAULT false;
UPDATE "tree_settings" SET "livingDiscreet" = false WHERE "livingAskedAt" IS NULL;
UPDATE "persons" SET "familyView" = NULL
WHERE "familyView" = 'discreet'
  AND "treeId" NOT IN (SELECT "treeId" FROM "tree_settings" WHERE "livingAskedAt" IS NOT NULL);
