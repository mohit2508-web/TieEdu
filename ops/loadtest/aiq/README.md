# AIQ India 2026 load test

This is plan item 3.1 in AIQ_NEXT_LEVEL_PLAN.md. Run it **on staging only**, never on tieedu.in. The goal is to
check that 3,000 students taking the test at once (8,000 as a stretch goal) get fast answer saves.

## What it does

Each k6 virtual user is one student. Over about 10 minutes the students arrive and ping the
lobby. Then each one starts the test, answers all 25 questions with 10–50 seconds of
"thinking" each, and submits. That is the 20 December pattern: a rush at 11:00, then a steady
stream of answer saves.

## Steps

1. **Staging server.** Use a copy of production on a different host, with its own PostgreSQL and JSON store.
2. **Bank and window.** Import at least 25 test questions for each track. In admin → AIQ, set the
   test switch to **on** so starts are open now.
3. **Seed students.** In `backend/` on the staging box, with the staging `.env`:

   ```sh
   AIQ_LOADTEST=1 npx ts-node --transpile-only scripts/aiq-loadtest-seed.ts seed 3000 > tokens.json
   ```

   This adds users `loadtest-0` to `loadtest-2999`. Their emails end in `@loadtest.invalid`, so no mail can
   reach anyone. It also registers them for AIQ and prints one access token per student. The tokens last 3 hours.
   The script refuses to run without `AIQ_LOADTEST=1`, with `NODE_ENV=production`, or without `JWT_SECRET`.
4. **Run k6** from a machine close to the server, not from a laptop on Wi-Fi:

   ```sh
   k6 run -e BASE=https://<staging-host>/api -e TOKENS=./tokens.json -e VUS=3000 ops/loadtest/aiq/aiq-k6.js
   ```

5. **Watch** admin → AIQ → **live** while it runs. Look at tests running, saves failed (5 min), DB latency and
   errors. On the server, also watch `pm2 monit` for memory and CPU.
6. **Clean up:**

   ```sh
   AIQ_LOADTEST=1 npx ts-node --transpile-only scripts/aiq-loadtest-seed.ts clean
   ```

## Pass mark

| Check | Target |
|---|---|
| Answer saves failed | under 1% (`aiq_save_failed`) |
| Answer save time, 95th percentile | under 800 ms (`aiq_save_ms`) |
| Start and submit, 95th percentile | under 2 s |
| PostgreSQL connections | below the pool limit, with no "timeout exceeded" errors |
| API memory | flat, not climbing |

If saves slow down, check these first:

- the PostgreSQL pool size: set `PG_POOL_MAX` (default 10, up to 100) in the backend `.env` and restart. Keep it under the server's `max_connections` divided by the number of API processes,
- the slowest query in `pg_stat_statements`,
- whether the JSON store is being written on hot paths. It should not be: test answers live only in PostgreSQL.

## Notes

- The war room counts per API process. With PM2 cluster mode each process reports its own share.
- Test traffic from one IP is not rate limited: whole school labs share an IP.
