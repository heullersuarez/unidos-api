-- AlterTable
ALTER TABLE "quizzes"
ADD COLUMN "is_deleted" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "deleted_at" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "quiz_answers"
ADD COLUMN "is_invalidated" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "invalidated_at" TIMESTAMP(3);
