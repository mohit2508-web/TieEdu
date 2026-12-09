# TiEEdu Placement Cloud: how we protect your students' data

**For:** the college's management, IT head and Training & Placement Head
**Covers:** tpo.tieedu.in and the student and recruiter pages linked to it
**Last updated:** 9 December 2026

Items marked **[to confirm]** are still being decided. They will be filled in before your college signs.

## In one page

| Question | Answer |
|---|---|
| Who owns the data? | **Your college.** TiEEdu processes it only to run training and placements for you. This is written in the data processing agreement (DPA). |
| Can another college see our students? | **No.** There are two separate walls. **First wall:** every request is limited to your college by the signed-in account. **Second wall:** the database itself refuses rows from another college (PostgreSQL row-level security). We test both walls on every change. |
| Who in our college sees what? | It depends on the role your TPO Head gives each person. **Head of Department:** their own branches only. **Faculty mentor:** their own mentees only. **Management:** totals only, no names. **Trainers:** no contact details. |
| Are phone numbers safe? | **Yes.** Phone numbers are stored encrypted (AES-256-GCM). Contact details are hidden by default, and every "reveal" is logged with who and when. |
| Can staff mass-download student data? | **Not without approval.** A company list needs the TPO Head's approval. Only the person who asked can download it, and only for 10 minutes. Every file is watermarked with who asked, who approved and when. Contact columns need special permission. |
| What if an account is stolen? | Staff who handle data (TPO Head, officers, data officers) must use **two-step sign-in** with an authenticator app. Sessions lock after 30 minutes idle and 12 hours at most. Five wrong codes lock the account for 15 minutes. |
| What if someone opens too many profiles? | Opening **150 student profiles in an hour** raises an alert on your Security page. At **400 an hour**, the account is paused. |
| Do recruiters see our students? | Only a recruiter **verified by TiEEdu**, and only if your college gives them access to a drive. Even then, they see **only students who said yes**: name, college email, branch, CGPA and verified skills. They never see phone numbers. You can remove a recruiter's access at any time. |
| Is anything public? | Only what your **TPO Head publishes**: placement totals, counted from offers your cell has checked. No names are published, and branches with fewer than 5 students are combined. |
| Is every change recorded? | **Yes.** Imports, drive results, offers, approvals, exports and publishing all go to an audit log. You can read it, and it cannot be edited from the app. |
| Can students see their own data? | **Yes.** Each student can download everything held about them and ask your cell to correct a field. Your team answers on the Data requests page. |
| How long is data kept? | **You decide.** Set the number of years after a batch graduates. After that, your TPO Head can anonymise the batch. Names, contacts and roll numbers are removed, and only the counts stay for accreditation. |
| Can we take our data and leave? | **Yes.** At the end of the contract, we hand over a full export and then delete your data. See "Leaving" below. |

## Details for your IT team

**Hosting**
- Hosting: a dedicated server. Its location is **[to confirm]**.
- Database: PostgreSQL 16.
- Connections: HTTPS only, with TLS certificates from Let's Encrypt.
- The portal runs on its own address, tpo.tieedu.in, and is hidden from search engines.

**Web protections**
The portal sends these headers on every page:
- `X-Frame-Options: DENY`
- `X-Content-Type-Options: nosniff`
- `Referrer-Policy: strict-origin-when-cross-origin`
- a Permissions-Policy that turns off the camera, microphone and location

**Sessions**
- Signed tokens.
- A separate step-up cookie for two-step sign-in. It is HTTP-only and limited to the placement API path.
- Signing in to the portal is separate from signing in to tieedu.in.

**Encryption**
- Phone numbers: AES-256-GCM. The key is held only in the server's environment, never in the database.
- Email addresses: stored as written, because students link their accounts by email. They are still hidden in the app until revealed, and each reveal is logged.

**Backups**
A database backup script with a restore check is ready. How often backups run, and how long they are kept, are **[to confirm]**.

**Testing**
These tests run on every change:
- an automated probe that tries to reach another college's data, missing or forged tokens, 2FA bypass, out-of-scope roles and SQL injection;
- a load test with 20,000 students.

An external penetration test (VAPT) is planned before the first pilot. The scope is in `ops/tpo/SECURITY_PENTEST_SCOPE.md`, and we will share the summary report when it is ready.

**Certifications:** none yet. We do not claim ISO 27001 or SOC 2.

## Your part
- Give each person only the role they need, and remove access when they leave. The TPO Head can do this from the portal.
- Use the "Reveal" button only when you need a contact.
- Keep exported files inside the college, and delete them after the drive.
- Tell students how their data is used. We give you a short notice text to share with them.

## If something goes wrong
If we confirm a breach that affects your data, we tell your TPO Head and your named contact **without delay**. We say what happened, which data was affected, and what we are doing about it. We then help you meet your own duties under the DPDP Act, 2023.

- Our target: within **24 hours** of confirming the breach **[to confirm with counsel]**.
- Security contact: **[to confirm]**.

## Leaving
At the end of the contract:
1. We export every placement record your college holds: students, semesters, skills, drives, offers, notices, debriefs, the audit log and settings. The export is a single file, sent through the channel named in the agreement.
2. We then delete it all from the live database. Deletion needs the college's name to be typed twice, and the export always runs first.
3. Copies in backups expire on the backup schedule **[to confirm]**.
