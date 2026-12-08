# TiEEdu Exam: pilot and launch checklist (E9e)

One place for everything that must be true before real exams. Each line says who does it.
- **Machine-checked:** `cd exam/api && npm run launch:check` on the server prints GO / NO-GO with a fix for each problem.
- **Everything else:** below, ticked by a person.

Related: `exam/OPERATIONS.md` (running it), `exam/SECURITY_PENTEST_SCOPE.md` (the pen test), plan §13–14 and the build log §16.

## 1. Decisions (owner)

- [ ] Exam team names: 2 super admins (two different people), an ops manager, a proctor lead, proctors and invigilators (plan §14 #4).
- [ ] Pilot partners: one friendly company and one college (GLA) (§14 #12).
- [ ] Pricing for companies and colleges (§14 #10).
- [ ] Wording of the **re-test policy** (`OPERATIONS.md` §5).
- [ ] Where alerts go (`EXAM_ALERT_WEBHOOK`: WhatsApp or Telegram relay, Slack …), and who is on call during exams (`OPERATIONS.md` §7).
- [ ] Fellowship: the GLA test date, and who writes and reviews the questions (they need TiEEdu Exam staff accounts).
- [ ] Under-18 candidates (school contests, school exams): verifiable parental consent is required by the DPDP Act. **Not built.** Decide before any under-18 event.
- [ ] Upgrade the web app to a fully patched Next.js major version before general launch (E9a). The same question applies to tieedu.in's own frontend.

## 2. Legal (owner + lawyer)

- [ ] Privacy notice `/privacy`: review, then set `NEXT_PUBLIC_PRIVACY_REVIEWED=1`. Also confirm 3-year score retention, and what organisations may keep from downloads.
- [ ] Legal entity name (`NEXT_PUBLIC_LEGAL_NAME`), Grievance Officer name and email (`NEXT_PUBLIC_GRIEVANCE_NAME`, `NEXT_PUBLIC_GRIEVANCE_EMAIL`), and that mailbox exists.
- [ ] Platform agreement for organisations (E3a): currently a pilot draft.
- [ ] Proctoring consent notice and appeal wording (E4).
- [ ] Security contact mailbox `security@tieedu.in` exists (`/security`, security.txt).

## 3. Server and accounts (whoever runs the server)

- [ ] **Separate database** `tieedu_exam` with its own user; the main site's user cannot read it.
- [ ] Exam `.env`:
  - `NODE_ENV=production`, `EXAM_WEB_URL=https://exam.tieedu.in`, `EXAM_TRUST_PROXY=1`;
  - `EXAM_SUPER_ADMIN_IPS`, `EXAM_DATA_KEY` (backed up **off** the server, two owners);
  - `EXAM_HEALTH_TOKEN`.
- [ ] Nginx exactly as in `exam/README.md` (`/v1` to the API, `/_next/image` blocked), TLS on.
- [ ] **Object storage** (private bucket and CORS for exam.tieedu.in): `EXAM_MEDIA_S3_*`. Needed for L2 and file answers.
- [ ] **Code runner**: `EXAM_PISTON_URL` and `EXAM_PISTON_KEY`, with the output-limit script; a hard cap on parallel runs on the shared box.
- [ ] **tieedu.in bridge**: `EXAM_TIEEDU_*` on both sides; the `tieedu_exam` provider row on tieedu.in; one real end-to-end run on staging (E3d).
- [ ] Cron jobs (`OPERATIONS.md` §1): monitor, backup, audit check, restore drill.
  - **Watch the first backup and the first restore drill.** The scripts have not been run yet.
- [ ] The first two super admins set up (bootstrap script), each with an authenticator app, then the rest of the team by invite.
- [ ] `npm run launch:check` shows **GO**.

## 4. Tests that need real things (owner + team)

- [ ] **Load test on staging Postgres** (E9d): 3,000 simulated candidates through the full flow (`EXAM_RATE_LIMITS=off` for that run only). Then the failover drill (`OPERATIONS.md` §6). For the GLA test: 1.5× the largest slot.
- [ ] **Safe Exam Browser** on real Windows and macOS machines: the config file, quit link, and a full exam (L3).
- [ ] **Test centre (L4)**:
  - a mock with 2–3 lab PCs;
  - the lab's public IP on the centre;
  - door check-in with phones;
  - SEB on the lab PCs.
- [ ] **Proctoring (L2)** with real webcams and lighting: tune the face and phone checks before the first paid L2 drive.
- [ ] tieedu.in pages that use TiEEdu Exam (skill-test switch, readiness switch, Fellowship test day), opened in a browser on staging.
- [ ] **External penetration test** on staging (`SECURITY_PENTEST_SCOPE.md`); fix critical, high and medium findings and retest.

## 5. The pilot

**Who:** one friendly company drive and one college internal exam (GLA), each with 50–300 candidates. TiEEdu staff proctor.

**Before:**
- [ ] Questions written and reviewed by two people, and the assessment published by a second person.
- [ ] Exam scheduled at the agreed level, with late entry set.
- [ ] Candidates registered (class list, drive registration or tieedu.in launch).
- [ ] The day-before checklist done (`OPERATIONS.md` §3).
- [ ] Staff briefed on the incident levels and the "Problem on our side: extra time for all" button.

**On the day:**
- [ ] The control room is staffed.
- [ ] Every incident is written down.
- [ ] No deploys (`deploy:guard`).

**After** (pass marks for general launch):
- [ ] No answer lost; every submitted exam scored.
- [ ] The two scorers agreed on every attempt (no `score_mismatch` task left open).
- [ ] Integrity reviews decided within 24 hours; appeals answered within 72 hours.
- [ ] **CSP report-only produced no reports** from real pages. Then switch it to enforcing (`next.config`: `Content-Security-Policy` instead of `-Report-Only`).
- [ ] The organisation released results through the two-person approval, and the score cards were correct.
- [ ] Written feedback from the company, the college, 10+ candidates and the proctors; fixes made.
- [ ] Backups and the restore drill were green during the pilot week.

## 6. General launch (owner)

- [ ] All of sections 1–5 ticked.
- [ ] `npm run launch:check`: GO.
- [ ] Public pages linked from tieedu.in: `/security`, `/privacy`, the re-test policy.
- [ ] Decide when to move off the shared server (plan §9.5 triggers). Big paid drives at L2+ should not share a box with the learning site.
- [ ] A date for the annual pen test, and monthly restore drills on the calendar.
