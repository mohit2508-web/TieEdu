# TiEEdu Exam: operations runbook (E9b)

For the exam team and whoever runs the server. Plan §9.3–9.5. Stage A means one shared VPS; see §9.5 for when to move.

## 1. Scheduled jobs (cron on the exam server)

| When | Command | Alerts |
|---|---|---|
| Every minute | `cd exam/api && npm run --silent monitor` | the API not answering, database down or slow, the exam engine stalled (time-ups not submitted), results not reaching tieedu.in, grading errors and backlog, scores stuck, CPU > 80% / RAM > 85% (critical during a live exam), disk < 10% |
| 02:30 nightly | `exam/ops/backup.sh` | backup failed |
| 03:00 nightly | `cd exam/api && npm run audit:verify` | audit chain broken (exit code 2): tell both super admins at once |
| 03:30 on the 1st | `exam/ops/restore-drill.sh` | restore failed |

- The monitor needs `EXAM_HEALTH_TOKEN` (the same value as the API; 24+ characters) and `EXAM_ALERT_WEBHOOK` (where alerts go).
- An alert is sent once, again every 30 minutes while it lasts, and "cleared" when it goes away.
- The backup encryption passphrase must also be kept **off the server** (two owners), or the backups cannot be restored after a server loss.

## 2. Deploys and restarts

- **Always run first:** `cd exam/api && npm run deploy:guard`.
  - It refuses (exit code 3, with the reasons) while anyone is writing or in a lobby, or a scheduled exam is running or starts within 60 minutes.
  - Window and on-demand exams count only while someone is in them.
  - This applies to restarts of **any** app on the shared box (tieedu.in too), and to Postgres maintenance.
- **Emergency override:** `DEPLOY_FORCE="what and why" npm run deploy:guard`. Tell the control room first; after the restart, use "Problem on our side: extra time for all" on each running exam.
- Migrations run at start. Read the build log for the migration number, and take a manual backup (`exam/ops/backup.sh`) before deploying one.

## 3. Exam-day checklist (scheduled exams)

**The day before:**
- `deploy:guard` is clean;
- no deploys planned;
- the last backup and restore drill are green;
- the code runner is answering (for coding exams);
- for L3/L4, the SEB config downloaded and tested on one lab PC;
- for L4, the lab IPs are set on the centre.

**60 minutes before:**
- the freeze starts automatically;
- monitor alerts all clear;
- the control room is open;
- proctors and invigilators are signed in (2FA);
- disk has more than 20% free.

**During:**
- watch the control room and the flag queue;
- answer candidates' messages;
- record incidents.

**After:**
- the integrity check runs when the sitting closes (or "Run integrity check");
- reviews are decided within 24 hours;
- results are released only after the two-person approval.

## 4. Incidents

| Level | Examples | Who | What to do |
|---|---|---|---|
| **P1** (exam stopped) | API down, database down, the engine stalled, a lab network cut for everyone | on-call + proctor lead | Restore service first, then **"Problem on our side: extra time for all"** for every running exam, with what happened. If more than 15 minutes were lost, or answers may be affected, offer a **re-test** (§5). Post-incident note within 48 hours. |
| **P2** (some candidates affected) | slow saves, a code-runner backlog, one lab's network | proctor lead | Extra time for the affected candidates (per candidate) or for all; record an incident. |
| **P3** (no exam impact) | results not yet sent to tieedu.in, a grading error, a backup warning | ops manager | Fix within one working day (Ops → tieedu.in link → retry; Exams → re-run failed grading). |

**Every P1/P2 gets a written note:**
- what happened, and when;
- who was affected;
- what we did for candidates;
- what we change so it does not happen again.

Keep the notes with the audit log.

## 5. Re-test policy (draft: the owner approves the wording before publishing)

> If an exam is disturbed by a problem on TiEEdu Exam's side (not the candidate's device or internet), we first give the lost time back. If more than 15 minutes were lost, or we cannot be sure every answer was saved, affected candidates may choose a re-test at no cost, within 7 days, with a fresh paper. The better of the two results does not apply: the re-test replaces the disturbed attempt. Problems with a candidate's own device or connection are handled by the time already built in (answers saved on the device, time keeps running) and, for proctored exams, by a proctor's judgement.

## 6. Failover drill (before the first paid drive; then every quarter)

1. On staging, run the load test (`exam/README.md`, load test section) with 300+ candidates.
2. In the middle of the test, restart the API process (`pm2 restart tieedu-exam-api`).
3. **Expected:**
   - candidates' pages keep answers on the device and sync when the API is back;
   - no answer is lost (the load test reports lost saves);
   - time-ups after the restart are submitted by the engine;
   - the monitor alerts within 2 minutes and clears after.
4. Write down the gap in seconds and anything that broke.

## 7. Contacts (fill in)

| Role | Name | Phone | When |
|---|---|---|---|
| On-call (server) | | | P1, any time during exams |
| Proctor lead | | | exam days |
| Ops manager | | | working hours |
| Super admins (2) | | | audit chain alert, security |

## 8. Super admin VPN (when home or office IPs change)

Super admins can sign in only from `EXAM_SUPER_ADMIN_IPS`. Home IPs change, so the server runs a small WireGuard VPN and the super admins' VPN addresses (10.66.66.x) go in that list. Run `exam/ops/vpn.sh` as root on the server:

- `install`: once. Opens UDP 51820 (also allow it in Contabo's panel firewall, if that is on).
- `add <device>`: one per laptop or phone. It prints a QR code (phone) and a config (laptop) for the WireGuard app, and adds the device's address to the list. The config is a key: never send it in chat or email.
- Test it: VPN on, https://ifconfig.me shows the server's IP, then sign in as super admin.
- `lock`: once every super admin has signed in through the VPN, the list becomes VPN devices only.
- `remove <device>`: a lost or old device.
- `list`: devices and when each last connected.

Turn the VPN on only for super admin work. While it is on, all of the device's traffic goes through the exam server.
