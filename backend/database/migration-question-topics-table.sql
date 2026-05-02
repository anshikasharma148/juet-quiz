-- Add a dedicated topic/folder table for question bank management.
-- Run once on existing DB:
-- mysql -u juetquiz -p juetquiz < backend/database/migration-question-topics-table.sql

USE juetquiz;

CREATE TABLE IF NOT EXISTS question_topics (
  id INT AUTO_INCREMENT PRIMARY KEY,
  subject_id INT NOT NULL,
  created_by INT NOT NULL,
  name VARCHAR(150) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_topic_subject_faculty_name (subject_id, created_by, name),
  FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE CASCADE,
  FOREIGN KEY (created_by) REFERENCES faculties(id) ON DELETE CASCADE
);

