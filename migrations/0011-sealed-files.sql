-- Files stored before encryption cannot be opened by the encrypted store. Expiring them lets the
-- ordinary cleanup delete each file with its row.
UPDATE artifacts SET expires_at = created_at;
