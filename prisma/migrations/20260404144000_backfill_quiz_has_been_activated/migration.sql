-- Backfill quizzes that have already been active or already received answers
UPDATE "quizzes"
SET "has_been_activated" = true
WHERE "is_active" = true
   OR "id" IN (SELECT DISTINCT "quiz_id" FROM "quiz_answers");
