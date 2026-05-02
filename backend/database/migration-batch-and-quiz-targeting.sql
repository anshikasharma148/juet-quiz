-- Batch (B1-B12) for students; quiz targeting by batch/year/semester.
-- Run once: mysql -u juetquiz -p juetquiz < backend/database/migration-batch-and-quiz-targeting.sql

USE juetquiz;

ALTER TABLE students
  ADD COLUMN batch VARCHAR(5) NOT NULL DEFAULT 'B1' AFTER semester;

ALTER TABLE quizzes
  ADD COLUMN target_batches VARCHAR(50) NOT NULL DEFAULT '*' AFTER questions_count,
  ADD COLUMN target_years VARCHAR(20) NOT NULL DEFAULT '*' AFTER target_batches,
  ADD COLUMN target_semesters VARCHAR(30) NOT NULL DEFAULT '*' AFTER target_years;
