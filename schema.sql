CREATE TABLE IF NOT EXISTS posts (
 id TEXT PRIMARY KEY, channel TEXT NOT NULL, channel_title TEXT NOT NULL,
 message_id INTEGER NOT NULL, text TEXT NOT NULL DEFAULT '', date TEXT, url TEXT NOT NULL,
 image_url TEXT, file_url TEXT, file_name TEXT, file_type TEXT, fetched_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_posts_date ON posts(date DESC);
CREATE INDEX IF NOT EXISTS idx_posts_channel_date ON posts(channel,date DESC);
CREATE TABLE IF NOT EXISTS channels (
 username TEXT PRIMARY KEY, title TEXT NOT NULL, enabled INTEGER NOT NULL DEFAULT 1,
 added_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS fetch_state (
 key TEXT PRIMARY KEY, last_fetch TEXT NOT NULL
);
