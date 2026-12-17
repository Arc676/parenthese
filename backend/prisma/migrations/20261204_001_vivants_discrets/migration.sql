-- Vivants discrets pour la famille. Les arbres existants gardent leur affichage (false), les nouveaux partent discrets.
ALTER TABLE "tree_settings" ADD COLUMN "livingDiscreet" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "tree_settings" ALTER COLUMN "livingDiscreet" SET DEFAULT true;
ALTER TABLE "tree_settings" ADD COLUMN "livingAskedAt" TIMESTAMP(3);
ALTER TABLE "persons" ADD COLUMN "familyView" TEXT;
