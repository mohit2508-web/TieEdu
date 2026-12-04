// Password hashing (scrypt) and file work use libuv's pool; 4 threads queue up
// behind a sign-in surge at the start of an exam. Must be set before first use.
process.env.UV_THREADPOOL_SIZE ||= '8';

import { loadConfig } from './config';
import { pgDb } from './db/db';
import { migrate } from './db/schema';
import { createApp } from './http/app';
import { sweep } from './services/ops';
import { createRunnerEngine } from './runner/engine';
import { pistonExecutor } from './runner/judge';

/** TiEEdu Exam API entry point. Runs as its own PM2 process (`tieedu-exam-api`). */
async function main() {
  const config = loadConfig();
  const db = pgDb({ connectionString: config.databaseUrl, ssl: config.databaseSsl, max: Number(process.env.EXAM_PG_POOL_MAX) || 20 });
  const applied = await migrate(db, (m) => console.log(`[exam-api] migrate: ${m}`));
  if (applied.length) console.log(`[exam-api] applied migrations ${applied.join(', ')}`);

  // Stage A shares one server: keep code execution to a few runs at once (plan §9.5).
  const engine = createRunnerEngine(db, config.dataKey, pistonExecutor(process.env.EXAM_PISTON_URL, process.env.EXAM_PISTON_KEY), Number(process.env.EXAM_JUDGE_CONCURRENCY) || 2, config.bridge);
  engine.start();
  const app = createApp({ db, ...config, engine });
  const server = app.listen(config.port, '127.0.0.1', () => console.log(`[exam-api] listening on 127.0.0.1:${config.port}`));

  const runSweep = () => sweep(db).then(
    (r) => (r.expiredGrants || r.escalated) && console.log(`[exam-api] sweep: ${JSON.stringify(r)}`),
    (e) => console.error('[exam-api] sweep failed:', e?.message || e)
  );
  const timer = setInterval(runSweep, 5 * 60_000);
  timer.unref();
  void runSweep();

  const stop = () => {
    clearInterval(timer);
    engine.stop();
    server.close(() => db.close().finally(() => process.exit(0)));
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);
}

main().catch((e) => {
  console.error('[exam-api] failed to start:', e?.message || e);
  process.exit(1);
});
