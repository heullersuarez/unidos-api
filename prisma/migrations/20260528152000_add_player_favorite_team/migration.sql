-- CreateEnum
CREATE TYPE "FavoriteTeamLeague" AS ENUM ('serie_a', 'serie_b');

-- AlterTable
ALTER TABLE "players"
ADD COLUMN "favorite_team_name" VARCHAR(80),
ADD COLUMN "favorite_team_badge_url" TEXT,
ADD COLUMN "favorite_team_league" "FavoriteTeamLeague";
