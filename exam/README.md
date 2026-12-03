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

## Local development (no Postgres needed)

```bash
cd exam/api && npm install
npx ts-node --transpile-only scripts/dev-pglite.ts --fresh   # prints the first super admin invite link
cd exam/web && npm install
EXAM_API_URL=http://127.0.0.1:5100 npm run dev              # http://localhost:3100/ops
```

Tests: `cd exam/api && npm test` (23 rule tests + 16 live checks on PGlite). Before committing web changes, run `npm run lint && npm run typecheck`.

## Deploy, Stage A: on the current VPS (plan §9.5)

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
   location /    { proxy_pass http://127.0.0.1:3100; proxy_set_header Host $host; proxy_set_header X-Forwarded-For $remote_addr; }
   ```
   `X-Forwarded-For $remote_addr` (not `$proxy_add_x_forwarded_for`) stops a client from faking its IP past the super-admin allow-list.
5. **First super admin** (works only once, on an empty console):
   ```bash
   cd exam/api && npm run bootstrap:super-admin -- --email you@tieedu.in --name "Your Name"
   ```
   Open the printed link from an allowed IP, set the password, scan the QR code and save the recovery codes. Then add the **second** super admin from the console.
6. **Daily cron**: `cd exam/api && npm run audit:verify || <alert both super admins>`. Add `tieedu_exam` to the existing Postgres backup script.
7. **Deploy freeze**: from E2 onwards, never restart these processes during a live exam slot.
