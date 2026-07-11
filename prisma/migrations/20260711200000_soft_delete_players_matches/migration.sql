-- Add soft delete to players
ALTER TABLE "players" ADD COLUMN "deleted_at" TIMESTAMP(3);

-- Add soft delete to matches
ALTER TABLE "matches" ADD COLUMN "deleted_at" TIMESTAMP(3);

-- Remove old unique constraint on cpf (replace with partial unique index)
ALTER TABLE "players" DROP CONSTRAINT IF EXISTS "players_cpf_key";

-- Remove old unique constraint on jerseyNumber + category (replace with partial unique index)
ALTER TABLE "players" DROP CONSTRAINT IF EXISTS "players_jersey_number_category_key";

-- Partial unique index: cpf unique only among non-deleted players
CREATE UNIQUE INDEX "players_cpf_active_unique" ON "players"("cpf") WHERE "deleted_at" IS NULL;

-- Partial unique index: jerseyNumber + category unique only among non-deleted players
CREATE UNIQUE INDEX "players_jersey_number_category_active_unique" ON "players"("jersey_number", "category") WHERE "deleted_at" IS NULL;
