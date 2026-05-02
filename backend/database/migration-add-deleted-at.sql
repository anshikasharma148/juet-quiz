-- Add deleted_at for soft-delete of verified users by admin.
-- Run once on existing DB: mysql -u juetquiz -p juetquiz < backend/database/migration-add-deleted-at.sql

USE juetquiz;

ALTER TABLE users ADD COLUMN deleted_at TIMESTAMP NULL;
