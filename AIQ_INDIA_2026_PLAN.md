# AIQ India 2026 — tieedu.in/aiq build plan

India's National AI Quiz for Students, run by TiEEdu with APD Academy as Knowledge Partner.
Event plan and copy: https://claude.ai/artifact/XAiKuMavwy8iG9XxNVaEqL · Designs: https://claude.ai/artifact/LaXTzTMysjryyw2uNjCST9

## Fixed facts

| What | When (IST) |
| --- | --- |
| Registration opens | Thu 26 Nov 2026, 00:00 |
| Daily AI question | 26 Nov – 19 Dec |
| Test window | Sun 20 Dec 2026, 11:00 – 14:00 (last start 13:35) |
| Registration closes | Sun 20 Dec, 13:00 |
| Results | 20 Dec, published by admin (~15:30) |

Tracks: `junior` (Class 8–10), `senior` (Class 11–12), `college`. Test: 25 MCQs, 25 minutes,
8 points each = AIQ out of 200. Ties: score, then less time, then more correct in the last 10.

## Rules that shape the code

1. **Registering is a TiEEdu account.** `/aiq/register` needs a signed-in user; Unstop only sends people here.
2. **Attempts live in PostgreSQL (`aiq_*` tables), never in db.json.** 8,000 students autosaving answers
   in 3 hours would rewrite the 14 MB JSON store hundreds of times a minute. Same contract as `trk_*`:
   a 503 when the database is down; tests run the real SQL on PGlite.
3. **Under-18 tracks need a parent**: parent name + parent email + parent consent tick (DPDP Act 2023).
4. **Sponsors get only opt-in contacts** (`consent_contact`); nothing is shared otherwise.
5. **Leaderboards**: minors show as first name + initial; adults can hide their name (`show_name`).
6. **Admin overrides** live in `db.settings.aiq`: registration `auto|on|off`, test `auto|on|off`,
   `results_published`, `dry_run_emails` (staff who may take the test outside the window; their
   attempts are marked `dry_run` and can be wiped).

## Phases

- [x] A. Backend: tables, engine, registration, institutions + tracking codes, referrals, daily
      question + streak, practice test, test attempt (start, autosave, tab log, submit, auto-submit),
      results (national/state/institution ranks, badges), leaderboards, admin (overview, registrations
      CSV, institutions, question import, settings, compute results, dry-run reset).
- [x] B. Frontend: /aiq landing (countdown, tracks, prizes, speakers, FAQ), /aiq/register,
      /aiq/dashboard, /aiq/practice, /aiq/test, /aiq/leaderboard, header strip, admin tab.
- [ ] C. Before 15 Dec: question bank import (owner content), APD speaker names on the page,
      load test (3,000 active), dry run 16 Dec.
- [x] D1. Rank card (story 1080x1920 + square 1080x1080 PNG, drawn in the browser, share or download)
      and signed certificate PDF (aiq_certificate, same Ed25519 key and /verify page as course
      certificates; kinds: participation, merit top 10% / 1%, finalist, champion, runner-ups;
      a changed result revokes the old serial). Admin: watermarked samples of every kind.
- [ ] D2. Before 20 Dec: results emails.
