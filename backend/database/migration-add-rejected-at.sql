-- Add rejected_at so rejected users stay visible and can be approved later.
-- Run once on existing DB: mysql -u juetquiz -p juetquiz < backend/database/migration-add-rejected-at.sql

USE juetquiz;

ALTER TABLE users ADD COLUMN rejected_at TIMESTAMP NULL AFTER is_verified;
