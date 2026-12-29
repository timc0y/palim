-- A check renders a manuscript without storing a book, so it has its own daily count.
CREATE TABLE operations_next (
  id TEXT PRIMARY KEY,
  owner TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK(kind IN ('render','upload','check')),
  created_at INTEGER NOT NULL
);
INSERT INTO operations_next SELECT id,owner,kind,created_at FROM operations;
DROP TABLE operations;
ALTER TABLE operations_next RENAME TO operations;
CREATE INDEX operations_owner_day ON operations(owner,kind,created_at);
CREATE INDEX operations_day ON operations(kind,created_at);
