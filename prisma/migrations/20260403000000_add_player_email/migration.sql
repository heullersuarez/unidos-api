-- AlterTable
ALTER TABLE "players" ADD COLUMN "email" VARCHAR(254);

-- CreateIndex
CREATE UNIQUE INDEX "players_email_key" ON "players"("email");
