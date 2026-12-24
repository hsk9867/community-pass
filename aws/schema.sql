-- AWS RDS(PostgreSQL)용 표. Cloudflare D1 의 cps_ 표와 같은 구조 (migrations/0002_sites.sql).
-- 시각은 1970년부터의 밀리초라 BIGINT. 실행: psql "$DATABASE_URL" -f aws/schema.sql  (여러 번 돌려도 된다)
CREATE TABLE IF NOT EXISTS cps_users (
  site TEXT NOT NULL, id TEXT NOT NULL, pw TEXT NOT NULL, name TEXT NOT NULL, dong TEXT NOT NULL, ho TEXT NOT NULL, phone TEXT NOT NULL,
  birth TEXT NOT NULL DEFAULT '', joined_at BIGINT NOT NULL, last_login BIGINT NOT NULL, PRIMARY KEY (site, id)
);
CREATE TABLE IF NOT EXISTS cps_apps (
  site TEXT NOT NULL, no TEXT NOT NULL, user_id TEXT NOT NULL, item_id TEXT NOT NULL, item_name TEXT NOT NULL,
  cat TEXT NOT NULL DEFAULT '', cat_name TEXT NOT NULL DEFAULT '', period TEXT NOT NULL DEFAULT '',
  price INTEGER NOT NULL DEFAULT 0, qty INTEGER NOT NULL DEFAULT 1, amount INTEGER NOT NULL DEFAULT 0,
  name TEXT NOT NULL, dong TEXT NOT NULL, ho TEXT NOT NULL, phone TEXT NOT NULL, birth TEXT NOT NULL DEFAULT '',
  memo TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT '신청', created_at BIGINT NOT NULL, PRIMARY KEY (site, no)
);
CREATE INDEX IF NOT EXISTS cps_apps_user ON cps_apps(site, user_id);
CREATE INDEX IF NOT EXISTS cps_apps_created ON cps_apps(site, created_at);
CREATE TABLE IF NOT EXISTS cps_sessions (
  site TEXT NOT NULL, token TEXT PRIMARY KEY, kind TEXT NOT NULL, subject TEXT NOT NULL, expires_at BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS cps_settings (site TEXT NOT NULL, k TEXT NOT NULL, v TEXT NOT NULL, PRIMARY KEY (site, k));
CREATE TABLE IF NOT EXISTS cps_login_fail (site TEXT NOT NULL, k TEXT NOT NULL, n INTEGER NOT NULL, until BIGINT NOT NULL, PRIMARY KEY (site, k));
CREATE TABLE IF NOT EXISTS cps_admin_logs (
  id BIGSERIAL PRIMARY KEY, site TEXT NOT NULL, at BIGINT NOT NULL, ip TEXT NOT NULL DEFAULT '', action TEXT NOT NULL, detail TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS cps_admin_logs_at ON cps_admin_logs(site, at);
