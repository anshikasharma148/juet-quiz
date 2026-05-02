-- Add unfair means and violation tracking to quiz_attempts (run once on existing DBs)
-- Skip if columns already exist.
ALTER TABLE quiz_attempts ADD COLUMN unfair_means_flag BOOLEAN DEFAULT FALSE;
ALTER TABLE quiz_attempts ADD COLUMN violation_events JSON NULL;
