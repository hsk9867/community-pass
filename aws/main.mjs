/* 실제 실행: RDS 에 연결해 서버를 띄운다.  node aws/main.mjs
   DB 연결(둘 중 하나):
     · DATABASE_URL                     주소에 아이디·비밀번호까지 적는 방식
     · PGHOST + PGDATABASE + DB_SECRET_ARN   비밀번호를 AWS Secrets Manager 에서 읽는 방식(권장). RDS 가 비밀번호를 주기적으로 바꿔도
                                        새 연결을 맺을 때마다 다시 읽으므로 그대로 동작한다. 서버의 IAM 역할에 읽기 권한이 있어야 한다.
   그 밖: PORT(기본 8080), BIND(기본 127.0.0.1 — 앞에 nginx 를 둔다), TRUST_CF=1(Cloudflare 를 거쳐서만 들어올 때),
          PGSSL_CA(RDS 인증서 파일), SUPER_SETUP_UNTIL(통합관리자 첫 비밀번호 정하기 마감 시각) */
import { d1 } from './db.mjs'; import { start } from './server.mjs'; import { pool } from './pool.mjs';
const E = process.env;
const port = +E.PORT || 8080;
const app = await start({ db: d1(pool), port, host: E.BIND || '127.0.0.1', trustCf: E.TRUST_CF === '1', setupUntil: E.SUPER_SETUP_UNTIL });
console.log(new Date().toISOString(), '서버 시작: 포트 ' + port);
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, async () => { await app.close(); await pool.end(); process.exit(0); });
