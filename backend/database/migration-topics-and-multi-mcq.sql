-- Add topic support in question bank + multi-correct MCQ support.
-- Run once on existing DB:
-- mysql -u juetquiz -p juetquiz < backend/database/migration-topics-and-multi-mcq.sql

USE juetquiz;

ALTER TABLE questions
  ADD COLUMN topic_name VARCHAR(150) NULL AFTER question_type,
  ADD COLUMN correct_options VARCHAR(20) NULL AFTER correct_option;

ALTER TABLE attempt_answers
  ADD COLUMN selected_options VARCHAR(20) NULL AFTER selected_option;

