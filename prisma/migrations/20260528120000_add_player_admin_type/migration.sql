-- CreateEnum
CREATE TYPE "AdminType" AS ENUM ('principal', 'auxiliar');

-- AlterTable
ALTER TABLE "players"
ADD COLUMN "admin_type" "AdminType";

-- Backfill existing admins as auxiliary by default
UPDATE "players"
SET "admin_type" = 'auxiliar'
WHERE "is_admin" = true AND "admin_type" IS NULL;
