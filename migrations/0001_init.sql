-- 커뮤니티 이용권 신청 서버 표 (홍스랩 DB 안에 cp_ 로 시작하는 표로 따로 둔다: 계정의 D1 개수 한도)
CREATE TABLE IF NOT EXISTS cp_users (
  id TEXT PRIMARY KEY,
  pw TEXT NOT NULL,              -- pbkdf2$반복$소금$해시
  name TEXT NOT NULL,
  dong TEXT NOT NULL,
  ho TEXT NOT NULL,
  phone TEXT NOT NULL,
  birth TEXT NOT NULL DEFAULT '',
  joined_at INTEGER NOT NULL,
  last_login INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS cp_apps (
  no TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  item_id TEXT NOT NULL,
  item_name TEXT NOT NULL,
  cat TEXT NOT NULL DEFAULT '',
  cat_name TEXT NOT NULL DEFAULT '',
  period TEXT NOT NULL DEFAULT '',
  price INTEGER NOT NULL DEFAULT 0,
  qty INTEGER NOT NULL DEFAULT 1,
  amount INTEGER NOT NULL DEFAULT 0,
  name TEXT NOT NULL,
  dong TEXT NOT NULL,
  ho TEXT NOT NULL,
  phone TEXT NOT NULL,
  birth TEXT NOT NULL DEFAULT '',
  memo TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT '신청',
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS cp_apps_user ON cp_apps(user_id);
CREATE INDEX IF NOT EXISTS cp_apps_created ON cp_apps(created_at);
CREATE TABLE IF NOT EXISTS cp_sessions (
  token TEXT PRIMARY KEY,        -- 쿠키 값의 SHA-256 (원본은 저장하지 않음)
  kind TEXT NOT NULL,            -- user | admin
  subject TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS cp_settings (k TEXT PRIMARY KEY, v TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS cp_login_fail (k TEXT PRIMARY KEY, n INTEGER NOT NULL, until INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS cp_admin_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at INTEGER NOT NULL,
  ip TEXT NOT NULL DEFAULT '',
  action TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS cp_admin_logs_at ON cp_admin_logs(at);
