-- Members: people who have been approved to log in and book rooms / RSVP to events.
-- status: 'pending' (awaiting admin review) | 'approved' | 'rejected'
CREATE TABLE members (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  name TEXT NOT NULL,
  password_hash TEXT,          -- PBKDF2-SHA256, base64. NULL for Google-only accounts
  password_salt TEXT,
  google_sub TEXT UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Only a SHA-256 of the cookie token is stored, so a DB leak does not leak live sessions.
CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  member_id INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL  -- unix seconds
);
CREATE INDEX idx_sessions_member ON sessions (member_id);

-- status: 'confirmed' | 'cancelled'. Instant booking; conflicts are rejected at insert time.
CREATE TABLE bookings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  room_id TEXT NOT NULL,
  member_id INTEGER NOT NULL REFERENCES members(id),
  title TEXT NOT NULL,
  description TEXT,
  kind TEXT NOT NULL,
  date TEXT NOT NULL,          -- YYYY-MM-DD
  start_time TEXT NOT NULL,    -- HH:MM
  end_time TEXT NOT NULL,
  attendees INTEGER NOT NULL,
  list_publicly INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'confirmed',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_bookings_slot ON bookings (room_id, date, status);
CREATE INDEX idx_bookings_member ON bookings (member_id);

-- A public event created from a member booking points back at it.
ALTER TABLE events ADD COLUMN booking_id INTEGER REFERENCES bookings(id);

CREATE TABLE rsvps (
  event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  member_id INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (event_id, member_id)
);
