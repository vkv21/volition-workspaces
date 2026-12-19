-- status: 'pending' (awaiting review) | 'approved' (public) | 'rejected'
CREATE TABLE events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  kind TEXT NOT NULL,
  starts_at TEXT NOT NULL,   -- ISO local datetime, e.g. 2026-12-05T10:00
  ends_at TEXT,
  host_name TEXT NOT NULL,
  host_contact TEXT NOT NULL, -- never returned by the public API
  capacity INTEGER,
  source TEXT NOT NULL DEFAULT 'community', -- 'community' | 'hall' (from a hall rental)
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_events_public ON events (status, starts_at);

CREATE TABLE pitches (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  contact TEXT NOT NULL,      -- never returned by the public API
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  looking_for TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE hall_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  contact TEXT NOT NULL,
  title TEXT NOT NULL,
  kind TEXT NOT NULL,
  date TEXT NOT NULL,         -- YYYY-MM-DD
  start_time TEXT NOT NULL,   -- HH:MM
  end_time TEXT NOT NULL,
  attendees INTEGER NOT NULL,
  details TEXT,
  list_publicly INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
