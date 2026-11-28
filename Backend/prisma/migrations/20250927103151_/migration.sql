/*
  Warnings:

  - You are about to alter the column `searchVector` on the `Project` table. The data in that column could be lost. The data in that column will be cast from `Unsupported("tsvector")` to `Text`.

*/
-- DropIndex (only if exists)
DROP INDEX IF EXISTS "project_search_idx";

-- Add searchVector column if it doesn't exist, or alter if it does
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'Project' AND column_name = 'searchVector') THEN
    ALTER TABLE "Project" ADD COLUMN "searchVector" TEXT;
  ELSE
    ALTER TABLE "Project" ALTER COLUMN "searchVector" SET DATA TYPE TEXT;
  END IF;
END $$;
