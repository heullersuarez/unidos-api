-- AlterTable
ALTER TABLE "players"
ADD COLUMN "admission_date" DATE;

-- Backfill existing rows with creation date when available
UPDATE "players"
SET "admission_date" = COALESCE(DATE("created_at"), CURRENT_DATE)
WHERE "admission_date" IS NULL;

-- Make required after backfill
ALTER TABLE "players"
ALTER COLUMN "admission_date" SET NOT NULL;
