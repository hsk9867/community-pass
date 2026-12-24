/* PostgreSQL 을 Cloudflare D1 처럼 쓰게 감싼다 (prepare → bind → first/all/run, batch).
   worker/index.js 를 고치지 않고 그대로 돌리기 위한 것. 물음표(?) 자리는 $1, $2 … 로 바꾼다. */
export const toPg = (sql) => { let i = 0; return sql.replace(/\?/g, () => '$' + ++i); };
export function d1(pool) {
  const st = (sql, args = []) => ({
    sql, args,
    bind: (...a) => st(sql, a),
    first: async () => (await pool.query(toPg(sql), args)).rows[0] ?? null,
    all: async () => ({ results: (await pool.query(toPg(sql), args)).rows }),
    run: async () => { await pool.query(toPg(sql), args); return {}; },
  });
  return {
    prepare: (sql) => st(sql),
    batch: async (list) => {   // D1 의 batch 처럼 모두 되거나 모두 안 되게
      const c = await pool.connect();
      try { await c.query('BEGIN'); for (const x of list) await c.query(toPg(x.sql), x.args); await c.query('COMMIT'); }
      catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; }
      finally { c.release(); }
    },
  };
}
