CREATE TABLE IF NOT EXISTS posts (
  id TEXT PRIMARY KEY,
  channel TEXT NOT NULL,
  channel_title TEXT NOT NULL,
  message_id INTEGER NOT NULL,
  text TEXT NOT NULL,
  date TEXT,
  url TEXT NOT NULL,
  image_url TEXT,
  fetched_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_posts_date ON posts(date DESC);
CREATE INDEX IF NOT EXISTS idx_posts_channel_date ON posts(channel, date DESC);
