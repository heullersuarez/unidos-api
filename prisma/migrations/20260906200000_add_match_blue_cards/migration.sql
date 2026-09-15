ALTER TABLE "match_players" DROP COLUMN IF EXISTS "blue_card";

CREATE TABLE IF NOT EXISTS "match_blue_cards" (
    "id" TEXT NOT NULL,
    "match_id" TEXT NOT NULL,
    "player_id" TEXT NOT NULL,
    CONSTRAINT "match_blue_cards_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "match_blue_cards_match_id_player_id_key" ON "match_blue_cards"("match_id", "player_id");
CREATE INDEX IF NOT EXISTS "match_blue_cards_player_id_idx" ON "match_blue_cards"("player_id");
DO $$ BEGIN
    ALTER TABLE "match_blue_cards" ADD CONSTRAINT "match_blue_cards_match_id_fkey" FOREIGN KEY ("match_id") REFERENCES "matches"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
    ALTER TABLE "match_blue_cards" ADD CONSTRAINT "match_blue_cards_player_id_fkey" FOREIGN KEY ("player_id") REFERENCES "players"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;