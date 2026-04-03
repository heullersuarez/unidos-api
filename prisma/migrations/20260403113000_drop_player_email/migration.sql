-- Drop email index and column from players if they exist
DROP INDEX IF EXISTS "players_email_key";
ALTER TABLE "players" DROP COLUMN IF EXISTS "email";
