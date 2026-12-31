Channel Hub v3
- Updated Worker, D1 binding and 10-minute scheduled polling with an 8-minute global cooldown to avoid duplicate polling.
- Add channel button stores public t.me channel usernames in D1.
- Text is parsed independently of media; photo and document links are extracted where Telegram public preview exposes them.
- Media proxy is allow-listed to Telegram domains.
IMPORTANT MIGRATION: Existing posts table needs new columns. Run the SQL below in D1 Console before deploying:
ALTER TABLE posts ADD COLUMN file_url TEXT;
ALTER TABLE posts ADD COLUMN file_name TEXT;
ALTER TABLE posts ADD COLUMN file_type TEXT;
CREATE TABLE IF NOT EXISTS channels (username TEXT PRIMARY KEY,title TEXT NOT NULL,enabled INTEGER NOT NULL DEFAULT 1,added_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS fetch_state (key TEXT PRIMARY KEY,last_fetch TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS idx_posts_date ON posts(date DESC);
CREATE INDEX IF NOT EXISTS idx_posts_channel_date ON posts(channel,date DESC);
Do NOT run the full schema.sql over an existing posts table without applying these ALTER statements; schema.sql is for fresh installs.
Deploy all files from this ZIP to the repository. Keep D1 binding name DB and existing database ID in wrangler.jsonc.
The Bot API cannot start a private chat with another bot. A user-account client (MTProto) requires explicit user login/session and secure secret storage; not included in this public-channel monitor.
Telegram public preview limits media visibility; unsupported or hidden files cannot be fetched through this method.
