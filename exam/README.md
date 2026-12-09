# TiEEdu Exam (exam.tieedu.in)

The separate exam and assessment portal. Plan: [TIEEDU_EXAM_PORTAL_PLAN.md](../TIEEDU_EXAM_PORTAL_PLAN.md).
It shares **nothing at runtime** with `backend/` or `frontend/`: it has its own database, its own secrets, its own staff logins and its own PM2 processes.

| Folder | What |
|---|---|
| `api/` | Express + TypeScript API, port 5100, PostgreSQL database `tieedu_exam` (tables `ex_*`) |
| `web/` | Next.js app, port 3100: public pages, candidate account, `/ops` console for the exam team |

## Phase E0 (built)

- Exam team accounts: invite link → password (12+ characters) → **mandatory two-factor** (authenticator app + 8 one-time recovery codes). Codes cannot be replayed. Lockout after 5 wrong tries for 15 minutes.
- 11 staff roles and the `ex.*` permission catalogue (`api/src/auth/permissions.ts`). The tieedu.in admin has no power here.
- Two-person rules: Super Admin, Ops Manager and Auditor roles need a second super admin; at most 2 super admins. While only one exists, their grants take effect at once, are marked `bootstrap_pair` in the audit log, and the home page warns.
- Super admins can sign in only from `EXAM_SUPER_ADMIN_IPS`, which is checked on every request.
- Organisations (company, college, contest host, plus TiEEdu itself): KYC checks (work email on the company domain, GSTIN/CIN, AISHE code), then **maker sends → a different person verifies**. Suspension needs a reason and is limited to the Ops Manager or a super admin.
- Access register: TiEEdu staff access to an org's data needs a reason and a second person's approval, and **expires on its own** (30 days by default, 90 at most). Even super admins need a grant to see an org's private questions.
- Tasks with escalation: a late task goes to the Ops Manager, and 24 hours later to the super admins. The sweep runs every 5 minutes.
- **Hash-chained audit log**: a database trigger blocks UPDATE, DELETE and TRUNCATE; `npm run audit:verify` finds any edited or missing row.
- Candidates: sign-up and sign-in with an Exam ID (`TXM-XXXXXX`).

## Phase E2 (runner)

- Staff schedule an exam ("sitting") of a published assessment version: scheduled (everyone starts together) or window (start any time); L0 practice or L1 secure mode; optional join code; candidates added by Exam ID or email.
- The candidate's paper is built in the lobby and downloaded **encrypted**; the key is released by the server only at the start time.
- **The timer is the server's** (`ends_at`); answers are accepted until `ends_at + 30 s`, then the attempt is submitted automatically (checked every 5 s).
- Answers are saved on the device first and sent in batches with sequence numbers (an older save never overwrites a newer one). If the internet drops, answers wait on the device; a reload or a new tab resumes the same attempt.
- L1: full screen required, second screen refused at start and detected during the exam, copy/paste/right-click blocked, devtools heuristic. The browser only reports; **the server counts strikes** and submits at the limit.
- Coding and SQL: candidates run sample tests only; final grading runs every test after submit through a queue with a concurrency limit (`EXAM_JUDGE_CONCURRENCY`, default 2 on the shared Stage A server).
- Submission receipt: a SHA-256 of every final answer, re-computable from the database.
- Staff: live roster (refreshes every 10 s), extra time and force-submit (with a recorded reason), results CSV (formula-safe), re-run failed grading.

Extra settings for `exam/api/.env`:
```
EXAM_PISTON_URL=http://<piston-host>:2000/api/v2   # code runner; without it, code runs say "not configured"
EXAM_PISTON_KEY=                                   # optional
EXAM_JUDGE_CONCURRENCY=2                           # runs at once; raise only on a bigger server
```

### Load test (before any paid drive)

Against a STAGING copy with real PostgreSQL (not PGlite, not production), with an open window-mode sitting that has a join code:
```bash
cd exam/api
npx ts-node --transpile-only scripts/loadtest.ts --base http://127.0.0.1:5100 --code DEMO1 --candidates 1000 --ramp 120 --minutes 10 --save-every 10
```
It prints p50/p95/p99 for every step. Pass = p95 save under 300 ms, no errors, no lost saves.

## Linking with tieedu.in (E3d)

tieedu.in already has the bridge (`backend/src/routes/bridge.routes.ts`). TiEEdu Exam is a provider in it.

**Quickest way** (both apps on the same server, tieedu.in's backend already built with the current code): `cd /var/www/tiedu && bash exam/ops/link-tieedu.sh`. It makes the two secrets, writes both `.env` files, registers the provider row, restarts both apps when no exam is live, and runs `npm run bridge:check` (two signed test requests that change nothing). Run `bridge:check` again any time. The manual steps follow.

On **tieedu.in** (admin, once):
1. Register a drive provider with code `tieedu_exam`, `launch_url` = `https://exam.tieedu.in/sso/tieedu`, and its secrets in the backend env under the provider's prefix (`<PREFIX>_INTROSPECT_SECRET`, `<PREFIX>_WEBHOOK_SECRET`, each 32+ random characters, different from each other).
2. In a mock drive, set the test's mode to external, provider `tieedu_exam`, and `provider_exam_id` = the **sitting id** of a TiEEdu exam on TiEEdu Exam (Ops → Exams; only TiEEdu's own exams are accepted).

On **TiEEdu Exam** (`exam/api/.env`), the same values:
```
EXAM_TIEEDU_BRIDGE_URL=https://tieedu.in/api/bridge
EXAM_TIEEDU_PROVIDER_CODE=tieedu_exam
EXAM_TIEEDU_INTROSPECT_SECRET=<same as tieedu.in>
EXAM_TIEEDU_WEBHOOK_SECRET=<same as tieedu.in>
```
What happens: Start on tieedu.in → `exam.tieedu.in/sso/tieedu?lt=…` → TiEEdu Exam exchanges the token with tieedu.in (server to server, signed) → the student is signed in (an Exam ID is created the first time) and lands on the exam lobby. `attempt.started` and, once scored, `attempt.completed` go back to tieedu.in through an outbox (retried with back-off for about 12 hours; failures listed under Ops → tieedu.in link, with a retry button). If an Exam account already uses the student's email, it is not linked automatically.

## Proctored exams, L2 (E4a)

L2 = L1 secure mode + camera, microphone, entire-screen share, ID card, selfie, room scan and (optionally) a phone side camera. The face and phone checks run **on the candidate's device** (MediaPipe, served from this site: `public/models/*.tflite` are committed, the wasm is copied into `public/mediapipe/` by `npm install` / `npm run build`). Video is never streamed; small pictures go **straight from the browser to object storage** with a 2-minute signed link (the API never handles the bytes).

Settings (API):

| Variable | Example |
|---|---|
| `EXAM_MEDIA_S3_ENDPOINT` | `https://eu2.contabostorage.com` |
| `EXAM_MEDIA_S3_REGION` | `default` (Contabo) or the AWS region |
| `EXAM_MEDIA_S3_BUCKET` | `tieedu-exam-media` (private bucket) |
| `EXAM_MEDIA_S3_KEY` / `EXAM_MEDIA_S3_SECRET` | the bucket's access key pair |

- The bucket must be **private** and allow CORS `PUT` and `GET` from `https://exam.tieedu.in` (header `content-type`).
- Without these settings, production refuses L2 pictures with a clear message ("Picture storage is not set up"); development uses a local folder (`exam/api/.dev-media/`, signed links, never in production).
- `next.config.mjs` allows camera, microphone and screen capture for this site only (`self`).
- Demo: `dev-pglite.ts --fresh --demo` adds **PROC1**, a proctored exam that also asks for the phone side camera.

## Safe Exam Browser, L3 (E5a)

- Choose level **L3** for a sitting (or "Safe Exam Browser" for a drive round). Candidates need Safe Exam Browser (free: https://safeexambrowser.org) on Windows or macOS.
- The exam page shows the **Config Key** and the **.seb file**. Before the first real exam, open the .seb file in SEB once (or in SEB's configuration tool), and if SEB shows a different Config Key or a Browser Exam Key, paste it under "Extra keys from SEB". Any listed key is accepted.
- Nothing to configure on the server. Nginx must pass the `X-SafeExamBrowser-*` headers through (it does by default).
- Demo: `dev-pglite.ts --fresh --demo` adds **LOCK1**.

## Test centres, L4 (E5b)

- **Test centres** (ops): add the lab with its rows × PCs, broken PCs, and the lab's public internet address (ask the college IT team; the address our server sees).
- Create the exam with level **L4** and the centre; add candidates; press **Give seats to the roster** on the exam page.
- On the day, invigilators (role "Centre Invigilator") open **Door check-in** on their phone: scan the candidate's QR (or type the code), check a photo ID, let in. The seat map shows who is in.
- Nginx must pass the real client address (`X-Forwarded-For`) and the API must run with the right `EXAM_TRUST_PROXY`, otherwise every request looks like it comes from the server itself.

## Contests (E7)

- **Ops → Contests**: create on a published assessment, publish (creates the contest exam and the practice round), then **Publish final results** after the contest (needs every integrity review closed). Certificates and share cards follow.
- Set `NEXT_PUBLIC_SITE_URL` (web) to the public address for canonical links, the sitemap and share links. Submit `https://exam.tieedu.in/sitemap.xml` in Google Search Console.
- Before a big contest, rehearse on staging: `dev-pglite.ts --demo --contest-load` (dev) or a real contest, then
  `npx ts-node --transpile-only scripts/loadtest.ts --base <api> --contest <slug> --candidates 500 --watchers 200 --minutes 5`.

## Local development (no Postgres needed)

```bash
cd exam/api && npm install
npx ts-node --transpile-only scripts/dev-pglite.ts --fresh --demo   # prints the first super admin invite link; --demo adds exams with codes DEMO1 / PRAC1
cd exam/web && npm install
EXAM_API_URL=http://127.0.0.1:5100 npm run dev              # http://localhost:3100/ops
```

Tests: `cd exam/api && npm test` (rule tests + live HTTP checks on PGlite for E0, E1 and E2). Before committing web changes, run `npm run lint && npm run typecheck`.

## Deploy, Stage A: on the current VPS (plan §9.5)

**Quickest way:** on the server, as root, after `git pull` on main:

```bash
cd /var/www/tiedu
SUPER_ADMIN_IPS="<your public IP>" CERT_EMAIL="<email>" bash exam/ops/setup-server.sh
```

It does steps 1–4 below, PM2, Nginx, TLS (once DNS points at the server) and the cron jobs. It is safe to run again; it stops at the first problem and says why. The manual steps follow.

1. **Database and user** (as the postgres superuser):
   ```sql
   CREATE ROLE exam_app LOGIN PASSWORD '<strong random>';
   CREATE DATABASE tieedu_exam OWNER exam_app;
   ```
   The main site's DB user must have **no** access to `tieedu_exam`.
2. **`exam/api/.env`** (never committed):
   ```
   NODE_ENV=production
   EXAM_DATABASE_URL=postgres://exam_app:<password>@127.0.0.1:5432/tieedu_exam
   EXAM_DATABASE_SSL=0
   EXAM_DATA_KEY=<64 hex chars: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))">
   EXAM_SUPER_ADMIN_IPS=<office IP(s), comma-separated>
   EXAM_WEB_URL=https://exam.tieedu.in
   EXAM_PORT=5100
   EXAM_TRUST_PROXY=1
   ```
   Keep a sealed offline copy of `EXAM_DATA_KEY`. If it is lost, every staff member must set up two-factor again.
3. **Build and start:**
   ```bash
   cd exam/api && npm ci && npm run build && npm run migrate
   cd ../web && npm ci && npm run build
   pm2 start dist/server.js --name tieedu-exam-api --cwd exam/api --max-memory-restart 400M   # cwd so .env is found
   EXAM_API_URL=http://127.0.0.1:5100 pm2 start npm --name tieedu-exam-web --cwd exam/web --max-memory-restart 500M -- start
   ```
4. **Nginx** server block for `exam.tieedu.in` (TLS via certbot):
   ```nginx
   location /v1/ { proxy_pass http://127.0.0.1:5100; proxy_set_header Host $host; proxy_set_header X-Forwarded-For $remote_addr; proxy_set_header X-Forwarded-Proto https; }
   location /_next/image { return 404; }   # E9a: no image optimizer (unused; its endpoint has had serious advisories)
   location /    { proxy_pass http://127.0.0.1:3100; proxy_set_header Host $host; proxy_set_header X-Forwarded-For $remote_addr; }
   ```
   `X-Forwarded-For $remote_addr` (not `$proxy_add_x_forwarded_for`) stops a client from faking its IP past the super-admin allow-list.
5. **First super admin** (works only once, on an empty console):
   ```bash
   cd exam/api && npm run bootstrap:super-admin -- --email you@tieedu.in --name "Your Name"
   ```
   Open the printed link from an allowed IP, set the password, scan the QR code and save the recovery codes. Then add the **second** super admin from the console.
6. **Operations (E9b)**: cron jobs (monitor every minute, encrypted nightly backup, audit check, monthly restore drill), the deploy freeze (`npm run deploy:guard` before every deploy or restart on the box), incidents and the re-test policy: see `exam/OPERATIONS.md`. Set `EXAM_HEALTH_TOKEN` (24+ characters) for the monitor.
7. **Deploy freeze**: from E2 onwards, never restart these processes during a live exam slot.
8. **Before real exams (E9e)**: `cd exam/api && npm run launch:check` must say GO, and `exam/LAUNCH_CHECKLIST.md` must be ticked (decisions, legal, server, real-world tests, the pilot).
