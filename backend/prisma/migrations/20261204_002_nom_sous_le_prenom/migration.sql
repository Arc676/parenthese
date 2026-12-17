ALTER TABLE "tree_settings" ADD COLUMN "surnameShown" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "tree_settings" ALTER COLUMN "surnameShown" SET DEFAULT true;
