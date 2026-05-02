-- Performance indexes for high traffic (~3000 users, 1500–2000 concurrent).
-- Run after schema and other migrations.

USE juetquiz;

-- List published quizzes (student dashboard, admin stats)
ALTER TABLE quizzes ADD INDEX idx_quizzes_published (is_published);

-- Pending users (admin verify list): unverified, not deleted
ALTER TABLE users ADD INDEX idx_users_pending (is_verified, deleted_at, login_type);

-- Attempt lookup by quiz + student (start/resume quiz)
-- Already have: idx_attempt_student_quiz (student_id, quiz_id). No change.

-- Optional: list attempts by quiz (faculty view). If you see slow faculty attempt lists, add:
-- ALTER TABLE quiz_attempts ADD INDEX idx_attempt_quiz_status (quiz_id, status);
