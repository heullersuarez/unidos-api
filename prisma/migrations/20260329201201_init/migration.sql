-- CreateEnum
CREATE TYPE "Category" AS ENUM ('novos', 'veteranos');

-- CreateEnum
CREATE TYPE "MatchResult" AS ENUM ('win', 'draw', 'loss');

-- CreateEnum
CREATE TYPE "Team" AS ENUM ('team1', 'team2');

-- CreateEnum
CREATE TYPE "MatchRole" AS ENUM ('starter', 'substitute');

-- CreateEnum
CREATE TYPE "TransactionType" AS ENUM ('income', 'expense');

-- CreateEnum
CREATE TYPE "TransactionCategory" AS ENUM ('monthly_fee', 'sponsorship', 'raffle', 'simple', 'materials', 'referee', 'other');

-- CreateEnum
CREATE TYPE "TransactionStatus" AS ENUM ('pending', 'finished');

-- CreateEnum
CREATE TYPE "SuspensionReason" AS ENUM ('permanente', 'saida_sem_debitos', 'saida_com_debitos', 'machucado');

-- CreateTable
CREATE TABLE "players" (
    "id" TEXT NOT NULL,
    "cpf" VARCHAR(11) NOT NULL,
    "full_name" TEXT NOT NULL,
    "nickname" VARCHAR(30),
    "birth_date" DATE NOT NULL,
    "category" "Category" NOT NULL,
    "jersey_number" INTEGER NOT NULL,
    "position" TEXT,
    "phone_number" VARCHAR(11),
    "profile_photo" TEXT,
    "password_hash" TEXT NOT NULL,
    "must_change_password" BOOLEAN NOT NULL DEFAULT true,
    "is_admin" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "players_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "matches" (
    "id" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "category" "Category" NOT NULL,
    "goals_for" INTEGER NOT NULL DEFAULT 0,
    "goals_against" INTEGER NOT NULL DEFAULT 0,
    "result" "MatchResult" NOT NULL,
    "team1_color" VARCHAR(7) NOT NULL,
    "team2_color" VARCHAR(7) NOT NULL,
    "man_of_the_match_id" TEXT NOT NULL,
    "observations" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "matches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "match_players" (
    "id" TEXT NOT NULL,
    "match_id" TEXT NOT NULL,
    "player_id" TEXT NOT NULL,
    "team" "Team" NOT NULL,
    "role" "MatchRole" NOT NULL,
    "goals" INTEGER NOT NULL DEFAULT 0,
    "own_goals" INTEGER NOT NULL DEFAULT 0,
    "yellow_card" BOOLEAN NOT NULL DEFAULT false,
    "second_yellow_card" BOOLEAN NOT NULL DEFAULT false,
    "red_card" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "match_players_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "financial_transactions" (
    "id" TEXT NOT NULL,
    "type" "TransactionType" NOT NULL,
    "category" "TransactionCategory" NOT NULL,
    "amount" DECIMAL(10,2) NOT NULL,
    "description" TEXT,
    "player_id" TEXT,
    "date" TIMESTAMP(3) NOT NULL,
    "status" "TransactionStatus" NOT NULL DEFAULT 'pending',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "financial_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "monthly_payments" (
    "id" TEXT NOT NULL,
    "player_id" TEXT NOT NULL,
    "month" SMALLINT NOT NULL,
    "year" SMALLINT NOT NULL,
    "amount" DECIMAL(10,2) NOT NULL,
    "paid" BOOLEAN NOT NULL DEFAULT false,
    "paid_at" TIMESTAMP(3),
    "financial_transaction_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "monthly_payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "suspensions" (
    "id" TEXT NOT NULL,
    "player_id" TEXT NOT NULL,
    "reason" "SuspensionReason" NOT NULL,
    "debt_amount" DECIMAL(10,2),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "suspensions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "trophies" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "image_url" TEXT,
    "has_points" BOOLEAN NOT NULL DEFAULT false,
    "points" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "trophies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "player_trophies" (
    "id" TEXT NOT NULL,
    "player_id" TEXT NOT NULL,
    "trophy_id" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "player_trophies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "quizzes" (
    "id" TEXT NOT NULL,
    "question" TEXT NOT NULL,
    "options" JSONB NOT NULL,
    "correct_answer" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "quizzes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "settings" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "monthly_fee_amount" DECIMAL(10,2) NOT NULL DEFAULT 30.00,
    "card_yellow" DECIMAL(10,2) NOT NULL DEFAULT 2.00,
    "card_second_yellow" DECIMAL(10,2) NOT NULL DEFAULT 5.00,
    "card_red" DECIMAL(10,2) NOT NULL DEFAULT 10.00,
    "points_presence" INTEGER NOT NULL DEFAULT 3,
    "points_win" INTEGER NOT NULL DEFAULT 3,
    "points_draw" INTEGER NOT NULL DEFAULT 1,
    "points_goal" INTEGER NOT NULL DEFAULT 1,
    "points_own_goal" INTEGER NOT NULL DEFAULT -1,
    "points_yellow_card" INTEGER NOT NULL DEFAULT -1,
    "points_second_yellow" INTEGER NOT NULL DEFAULT -3,
    "points_red_card" INTEGER NOT NULL DEFAULT -2,
    "points_man_of_match" INTEGER NOT NULL DEFAULT 5,
    "points_monthly_payment" INTEGER NOT NULL DEFAULT 5,
    "ranking_effective_date" TIMESTAMP(3),

    CONSTRAINT "settings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "players_cpf_key" ON "players"("cpf");

-- CreateIndex
CREATE UNIQUE INDEX "players_jersey_number_category_key" ON "players"("jersey_number", "category");

-- CreateIndex
CREATE UNIQUE INDEX "match_players_match_id_player_id_key" ON "match_players"("match_id", "player_id");

-- CreateIndex
CREATE UNIQUE INDEX "monthly_payments_financial_transaction_id_key" ON "monthly_payments"("financial_transaction_id");

-- CreateIndex
CREATE UNIQUE INDEX "monthly_payments_player_id_month_year_key" ON "monthly_payments"("player_id", "month", "year");

-- CreateIndex
CREATE UNIQUE INDEX "suspensions_player_id_key" ON "suspensions"("player_id");

-- CreateIndex
CREATE UNIQUE INDEX "player_trophies_player_id_trophy_id_key" ON "player_trophies"("player_id", "trophy_id");

-- AddForeignKey
ALTER TABLE "matches" ADD CONSTRAINT "matches_man_of_the_match_id_fkey" FOREIGN KEY ("man_of_the_match_id") REFERENCES "players"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "match_players" ADD CONSTRAINT "match_players_match_id_fkey" FOREIGN KEY ("match_id") REFERENCES "matches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "match_players" ADD CONSTRAINT "match_players_player_id_fkey" FOREIGN KEY ("player_id") REFERENCES "players"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "financial_transactions" ADD CONSTRAINT "financial_transactions_player_id_fkey" FOREIGN KEY ("player_id") REFERENCES "players"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "monthly_payments" ADD CONSTRAINT "monthly_payments_player_id_fkey" FOREIGN KEY ("player_id") REFERENCES "players"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "monthly_payments" ADD CONSTRAINT "monthly_payments_financial_transaction_id_fkey" FOREIGN KEY ("financial_transaction_id") REFERENCES "financial_transactions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "suspensions" ADD CONSTRAINT "suspensions_player_id_fkey" FOREIGN KEY ("player_id") REFERENCES "players"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "player_trophies" ADD CONSTRAINT "player_trophies_player_id_fkey" FOREIGN KEY ("player_id") REFERENCES "players"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "player_trophies" ADD CONSTRAINT "player_trophies_trophy_id_fkey" FOREIGN KEY ("trophy_id") REFERENCES "trophies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
