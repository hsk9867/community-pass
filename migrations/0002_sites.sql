-- 여러 단지용 표 (2026-12-22). 모든 표에 site 칸이 있고 단지끼리 섞이지 않는다. 예전 cp_ 표(단지 1곳용, 자료 0건)는 그대로 두고 쓰지 않는다.
CREATE TABLE IF NOT EXISTS cps_users (
  site TEXT NOT NULL, id TEXT NOT NULL, pw TEXT NOT NULL, name TEXT NOT NULL, dong TEXT NOT NULL, ho TEXT NOT NULL, phone TEXT NOT NULL,
  birth TEXT NOT NULL DEFAULT '', joined_at INTEGER NOT NULL, last_login INTEGER NOT NULL, PRIMARY KEY (site, id)
);
CREATE TABLE IF NOT EXISTS cps_apps (
  site TEXT NOT NULL, no TEXT NOT NULL, user_id TEXT NOT NULL, item_id TEXT NOT NULL, item_name TEXT NOT NULL,
  cat TEXT NOT NULL DEFAULT '', cat_name TEXT NOT NULL DEFAULT '', period TEXT NOT NULL DEFAULT '',
  price INTEGER NOT NULL DEFAULT 0, qty INTEGER NOT NULL DEFAULT 1, amount INTEGER NOT NULL DEFAULT 0,
  name TEXT NOT NULL, dong TEXT NOT NULL, ho TEXT NOT NULL, phone TEXT NOT NULL, birth TEXT NOT NULL DEFAULT '',
  memo TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT '신청', created_at INTEGER NOT NULL, PRIMARY KEY (site, no)
);
CREATE INDEX IF NOT EXISTS cps_apps_user ON cps_apps(site, user_id);
CREATE INDEX IF NOT EXISTS cps_apps_created ON cps_apps(site, created_at);
CREATE TABLE IF NOT EXISTS cps_sessions (
  site TEXT NOT NULL, token TEXT PRIMARY KEY, kind TEXT NOT NULL, subject TEXT NOT NULL, expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS cps_settings (site TEXT NOT NULL, k TEXT NOT NULL, v TEXT NOT NULL, PRIMARY KEY (site, k));
CREATE TABLE IF NOT EXISTS cps_login_fail (site TEXT NOT NULL, k TEXT NOT NULL, n INTEGER NOT NULL, until INTEGER NOT NULL, PRIMARY KEY (site, k));
CREATE TABLE IF NOT EXISTS cps_admin_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT, site TEXT NOT NULL, at INTEGER NOT NULL, ip TEXT NOT NULL DEFAULT '', action TEXT NOT NULL, detail TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS cps_admin_logs_at ON cps_admin_logs(site, at);
