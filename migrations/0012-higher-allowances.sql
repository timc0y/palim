-- New accounts start with 20 books and 20 sends a day. Accounts still on the old standard
-- allowance move up with them; one an operator set by hand keeps its value.
ALTER TABLE users ADD COLUMN daily_send_limit_new INTEGER NOT NULL DEFAULT 20
  CHECK(daily_send_limit_new BETWEEN 1 AND 20);
ALTER TABLE users ADD COLUMN daily_render_limit_new INTEGER NOT NULL DEFAULT 20
  CHECK(daily_render_limit_new BETWEEN 1 AND 20);
UPDATE users SET
  daily_send_limit_new = CASE daily_send_limit WHEN 3 THEN 20 ELSE daily_send_limit END,
  daily_render_limit_new = CASE daily_render_limit WHEN 2 THEN 20 ELSE daily_render_limit END;
ALTER TABLE users DROP COLUMN daily_send_limit;
ALTER TABLE users DROP COLUMN daily_render_limit;
ALTER TABLE users RENAME COLUMN daily_send_limit_new TO daily_send_limit;
ALTER TABLE users RENAME COLUMN daily_render_limit_new TO daily_render_limit;
