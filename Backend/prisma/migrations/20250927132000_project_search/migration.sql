-- Full Text Search support for Project (title, description, aiSummary, keywords)
-- Add tsvector column and index; create trigger for automatic updates.

-- Drop the column if it exists with wrong type (TEXT) and recreate as tsvector
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'Project' AND column_name = 'searchVector' AND data_type = 'text') THEN
    ALTER TABLE "Project" DROP COLUMN "searchVector";
  END IF;
END $$;

ALTER TABLE "Project" ADD COLUMN IF NOT EXISTS "searchVector" tsvector;

DROP INDEX IF EXISTS project_search_idx;
CREATE INDEX IF NOT EXISTS project_search_idx ON "Project" USING GIN ("searchVector");

CREATE OR REPLACE FUNCTION project_search_vector_update() RETURNS trigger AS $$
BEGIN
  NEW."searchVector" := to_tsvector('english', coalesce(NEW.title,'') || ' ' || coalesce(NEW.description,'') || ' ' || coalesce(NEW."aiSummary",'') || ' ' || coalesce(NEW.keywords,''));
  RETURN NEW;
END
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS project_search_vector_t ON "Project";
CREATE TRIGGER project_search_vector_t BEFORE INSERT OR UPDATE ON "Project"
  FOR EACH ROW EXECUTE FUNCTION project_search_vector_update();

-- Backfill existing rows (only if there are any)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "Project" LIMIT 1) THEN
    UPDATE "Project" SET title = title;
  END IF;
END $$;
