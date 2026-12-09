# Placement Cloud: pilot and onboarding plan

**For:** the TiEEdu team running a college pilot, and the college's TPO Head
**Pilot length:** 8 weeks, then a decision on renewal
**What we promise:** better preparation and less manual work for the placement cell. We never promise a placement rate.

## Before day 1 (TiEEdu)
- [ ] Production checks:
  - `PLACEMENT_PII_KEY` is set and the encryption backfill (`--apply`) has run;
  - the app connects as a database role without superuser or BYPASSRLS rights (on the Security page, the "Database second wall" and "Phone numbers encrypted" cards show as on);
  - `PLACEMENT_2FA` is not turned off;
  - backups are scheduled and a restore has been tested.
- [ ] tpo.tieedu.in is live:
  - DNS points to the server;
  - `ops/tpo/setup-tpo-host.sh` has run;
  - the Google sign-in origin is added, if the college uses Google sign-in.
- [ ] The DPA is signed. It is reviewed by counsel from `ops/tpo/DPA_TEMPLATE_DRAFT.md`, with the Security Sheet attached.
- [ ] The college is created in the admin Placement screen, and the TPO Head is invited. **Do not send credential emails without the owner's go-ahead.**
- [ ] For the sales demo before signing, use a sample college (`scripts/placementDemoTenant.ts --slug sample-<name> --confirm`), never real data.

## Week 1: set up
| Who | Task |
|---|---|
| TPO Head | Sign in at tpo.tieedu.in and turn on two-step sign-in. Invite officers, the data officer, HoDs (with their branches), faculty mentors and management. |
| Data officer | **Imports:** load the student masterfile and the current season's list, then semester results (paste or CSV). Check the preview, then commit. |
| TPO Head | **Drive Room → policy:** confirm or change the one-offer rule, the dream rule and the no-show rule. |
| TPO Head | **Companies:** mark which companies visit the campus and set campus cut-offs. |
| College | Send students the notice (DPA Annex C) and ask them to link their TiEEdu account to their roll number. |

**Exit check:**
- at least 90% of final-year students are on the roster;
- at least 50% have linked their accounts;
- the Command Center shows the season.

## Weeks 2–3: first numbers
- Students take the free skill tests. Skill levels appear within 30 minutes of each test.
- **Companies:** read who is Ready, Almost or Building for each recruiter. Use the what-if slider before agreeing cut-offs with a company.
- **Early warning:** mentors take the high-risk list.
- **Training & vendors:** record the training programmes and their members, so before/after results can be measured later.

**Exit check:**
- at least 40% of linked students have a verified skill;
- the TPO has opened the company pages for the next 3 recruiters.

## Weeks 3–6: run real drives
- Create each drive from the Drive Room. Use **notices** to reach eligible students, who apply on their TiEEdu drive page.
- Make company lists with the **export**: the officer asks, and the Head approves.
- If the company agrees, give their **verified recruiter** access. They enter round results, offers and interview slots themselves.
- Enter results from the company's list. Offers from the Drive Room count as checked.
- After each drive, invite students to share what was asked. Moderate their posts in the **Interview Vault**.

**Exit check:**
- at least 2 drives run fully in the Drive Room;
- results were entered within 2 days of each drive.

## Weeks 6–8: show the value
- **Offer proof:** check offers that came from outside the Drive Room.
- **Public record:** the TPO Head publishes checked numbers, if the college wants to. Put the badge on the college website.
- **Recruiter brochure:** fill in the college's details, then print or save it as a PDF for the next season's invitations.
- **Accreditation:** download the NAAC, NBA, NIRF and AISHE sheets and compare them with last year's manual work.
- **Pilot review with management** (from the platform's own numbers):
  - students tested, and the change in Ready counts;
  - drives run, and hours of data entry saved (the TPO's estimate);
  - checked offers;
  - recruiter feedback;
  - issues raised and fixed.

## Support during the pilot
- **Named TiEEdu contact:** [name, phone, hours] **[to confirm]**.
- **Response:** same working day for "cannot sign in" or "wrong data"; 2 working days for questions.
- **Weekly 20-minute call** with the TPO Head: what blocked you, what to fix next.
- Every bug report gets a written reply saying it is fixed, or saying why not.

## Ending or renewing
- **Renew:** keep everything as it is. The next season's students are added on top.
- **Leave:** within [30] days we hand over the full export, then delete the college's data (`scripts/placementCollegeData.ts`: export first, slug typed twice). We confirm the deletion in writing.
