-- Add optional image for questions (diagram, screenshot, etc.)
ALTER TABLE questions
  ADD COLUMN image_url VARCHAR(512) NULL AFTER question_text;
