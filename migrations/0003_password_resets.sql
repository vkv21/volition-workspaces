-- One-time password reset links. Only a SHA-256 of the emailed token is stored.
CREATE TABLE password_resets (
  token_hash TEXT PRIMARY KEY,
  member_id INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL,  -- unix seconds
  created_at INTEGER NOT NULL   -- unix seconds; used to throttle repeat requests
);
CREATE INDEX idx_password_resets_member ON password_resets (member_id);
