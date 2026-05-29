-- AlterTable
ALTER TABLE "matches"
ADD COLUMN "is_friendly" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "opponent_name" VARCHAR(120);
