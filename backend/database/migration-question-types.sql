-- Add question types (MCQ, descriptive, coding) and coding test cases.
-- Run once: mysql -u juetquiz -p juetquiz < backend/database/migration-question-types.sql

USE juetquiz;

ALTER TABLE questions
  ADD COLUMN question_type ENUM('mcq', 'descriptive', 'coding') NOT NULL DEFAULT 'mcq' AFTER uploaded_by,
  ADD COLUMN sample_input TEXT AFTER difficulty,
  ADD COLUMN sample_output TEXT AFTER sample_input,
  ADD COLUMN allowed_languages VARCHAR(255) AFTER sample_output;

ALTER TABLE questions
  MODIFY option_a TEXT NULL,
  MODIFY option_b TEXT NULL,
  MODIFY option_c TEXT NULL,
  MODIFY option_d TEXT NULL,
  MODIFY correct_option ENUM('A', 'B', 'C', 'D') NULL;

CREATE TABLE IF NOT EXISTS coding_test_cases (
  id INT AUTO_INCREMENT PRIMARY KEY,
  question_id INT NOT NULL,
  input_text TEXT,
  expected_output TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (question_id) REFERENCES questions(id) ON DELETE CASCADE
);

ALTER TABLE attempt_answers ADD COLUMN answer_text TEXT NULL AFTER selected_option;
