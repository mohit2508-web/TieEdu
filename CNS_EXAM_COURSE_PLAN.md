# Cryptography and Network Security — Complete Exam Preparation

Plan v2 (2026-11-17), based on the owner's revised brief. v1 ("CIPHER.READY") is replaced.

**Owner's rules for v2**
- Course name = the subject's own name. No brand name.
- **Free.** No price, no paid tiers, no personalised-price offer.
- For **all universities**. No university is named anywhere: not in the course, the PYQ tags, or the certificate.
- Paper pattern: **2, 5 and 10-mark questions**.
- **Term 1 added**: security basics, classical ciphers, DES, AES, modes (plus the number theory they need).
- **No labs / interactive widgets.** A pure course: lessons, diagrams, videos, PYQs, tests.
- Clean, uncluttered, diagram-first lessons. The overview and lessons are written in **points**, not paragraphs.
- **PYQs topic-wise**, with how often each question has come and its chance of coming again.
- **Guess papers** built from PYQ analysis, where most of the marks come from repeat questions.
- **Cheat sheet + last-minute revision.**
- Strong assessments, with an **"Exam Ready" certificate** at the end that the student is pushed to put on LinkedIn and tag TiEEdu.

Status (2026-11-18): **built, not committed, `published: false`.**
- 20 modules, 74 lessons, 730 questions; the final bank has 360.
- 3 guess papers: 83%, 82% and 85% of marks come from repeat topics.
- The certificate has a LinkedIn gate on the PDF.
- 163 verified video links across the 64 teaching lessons.

- An "Exam Ready" badge appears on the public profile once the LinkedIn step is done.
- My Certificates shows the LinkedIn step and the locked PDF.
- Browser check passed on a scratch backend (2026-11-18), phone + desktop, light + dark.
  - Covered: course page, lesson with diagram and videos, My Certificates, profile.
  - Covered: the lock → bad link rejected → good link → PDF download → badge flow.

Not done yet: video timestamps (§11).

---

## 1. Identity

| Field | Value |
|---|---|
| Title | **Cryptography and Network Security** |
| Subtitle | Complete Exam Preparation — Theory, Numericals, PYQs & Guess Papers |
| Slug / id / prefix | `cryptography-network-security` / `crs-cns` / `cns` |
| Price | Free (`is_free: true`, `price_inr: 0`) |
| Branch / level | `cse` (CSE / IT, also ECE electives) · beginner → advanced |
| Data dir | `backend/src/data/cnsCourse/` |
| Certificate | Certificate of Exam Readiness (§9) |

**Cover:** hand-designed SVG (same approach as the AI.FIRST cover).
- Deep navy background, with a faint diagonal stream of cipher text behind.
- Centre: a padlock drawn as a hexagon, with a key in the keyhole.
- Title "Cryptography and Network Security" in two lines; the small line "EXAM READY" in amber.
- Bottom chips: `2 · 5 · 10 marks` `PYQs` `Guess Papers` `Free`.
- Reads well in both light and dark card lists. Logo colour unchanged.

---

## 2. Course overview (exactly how it appears on the course page — points only)

**What you get**
- All 3 terms of the syllabus: Term 1, Term 2, Term 3
- 20 modules · 65 lessons · every topic in the standard syllabus
- A diagram for every process, every algorithm and every protocol
- Every numerical solved step by step: RSA, ElGamal, DH, DSS, Hill, Playfair, CRT, Euler and more
- Every topic answered at 2, 5 and 10 marks, written the way examiners mark
- PYQs topic-wise, showing how many times each was asked and the chance it comes again
- 3 guess papers built from PYQ analysis
- Module tests, part tests, 3 full mock papers and a final Exam-Ready test
- One-page cheat sheet and a last-night revision plan
- Best free YouTube videos, with timestamps (English + Hindi)
- Certificate of Exam Readiness

**Who it is for**
- B.Tech / BE / BCA / MCA / B.Sc students studying Cryptography & Network Security / Information Security
- Any university, any semester

**How to use it**
- Start test (20 min) → shows your weak modules
- Study module → module test → fix mistakes
- Part test after each term
- PYQs + guess papers in the last 2 weeks
- Final Exam-Ready test → certificate

---

## 3. Lesson design (clean, not cluttered)

Every lesson has the same 8 short sections, and only these 8. Nothing extra, no long paragraphs.

1. **In 30 seconds**: 3–5 points saying what this topic is and why it is asked.
2. **The diagram**: one main diagram (mermaid, or a hand-drawn SVG for cipher internals). The student
   should be able to rebuild the whole answer from this picture.
3. **Explained in points**: numbered steps that follow the diagram, one idea per point.
4. **Worked example**: only for numerical/algorithm topics, every step shown, final answer boxed.
5. **Watch**: 1 English and 1 Hindi video, with "watch mm:ss–mm:ss".
6. **Write it in the exam**: the 2-mark answer (2–3 lines), the 5-mark skeleton, the 10-mark skeleton,
   plus "the examiner gives marks for: …".
7. **Trap**: the 1–3 mistakes students make here (and slide/book errors, §7).
8. **Quick check**: 5 questions (MCQ / type the number / put the steps in order).

Diagram rule: **every diagram has a "memory hook"**: a short shape or rhyme that helps the student redraw it, e.g.
"Kerberos = 3 boxes, 6 arrows, 2 tickets"; "SSL handshake = Hello · Prove server · Prove client · Finish";
"ESP = trailer → encrypt → header → MAC → IP(50)".

---

## 4. Syllabus — 20 modules, 65 lessons

### Term 1 — Foundations (new)
| # | Module | Lessons |
|---|---|---|
| M1 | Security Basics | CIA + the security model · X.800: attacks (passive/active), services, mechanisms |
| M2 | Classical Ciphers | Caesar, monoalphabetic + frequency analysis · Playfair (5×5 matrix rules) · Hill (2×2 encrypt/decrypt, matrix inverse mod 26) + Vigenère + Vernam/OTP · transposition (rail fence, columnar) + cryptanalysis types + steganography |
| M3 | Number Theory & Algebraic Structures | modular arithmetic, Euclid + extended Euclid (multiplicative inverse) · Fermat, Euler φ, CRT, Miller–Rabin · groups, rings, fields · GF(p) and GF(2ⁿ) polynomial arithmetic (needed for AES) |
| M4 | Block Ciphers & DES | stream vs block, confusion/diffusion, Feistel structure · DES overall structure + initial/final permutation · round function (expansion, S-box, P-box) + key schedule · avalanche effect, DES weaknesses, 2DES meet-in-the-middle, 3DES |
| M5 | AES | AES structure, rounds by key size · SubBytes, ShiftRows, MixColumns, AddRoundKey · key expansion + AES vs DES |
| M6 | Modes & Stream Ciphers | ECB, CBC, CFB, OFB, CTR (diagram + error propagation) · stream ciphers, RC4, random number generation |

### Term 2 — Integrity & Public Key (from Term2.pdf)
| # | Module | Lessons |
|---|---|---|
| M7 | Message Authentication & MAC | the 8 attacks → privacy / authentication / signature · 3 authenticator types + 3 MAC configurations · MAC requirements, brute force 2^(k−n), **HMAC & CMAC** |
| M8 | Hash Functions & Birthday Attack | 4 ways to use a hash (a–d) · requirements: one-way, weak, strong; effort 2ⁿ, 2ⁿ, 2^(n/2); MAC = min(2^k, 2^n) · the 4 birthday problems, why 23 is enough |
| M9 | SHA-512 (+ MD5 overview) | SHA family table + padding/length + 8 IVs · message schedule Wₜ (σ₀, σ₁) · round function (Ch, Maj, Σ₀, Σ₁, Kₜ) + output |
| M10 | Public Key & RSA | ingredients, encryption vs authentication with public keys · RSA key generation/encryption/decryption + worked examples · fast modular exponentiation · attacks on RSA (factorisation, chosen ciphertext, broadcast/CRT, decryption exponent, common modulus) |
| M11 | Discrete Log & ElGamal | primitive roots, cyclic groups · discrete log tables · ElGamal encryption (worked p=11 example) |
| M12 | Digital Signatures | conventional vs digital, process, sender's keys · signing the digest, services, non-repudiation, confidentiality · RSA + ElGamal signatures · DSS/DSA |

### Term 3 — Keys, Threats & Protocols (from Term3.pdf)
| # | Module | Lessons |
|---|---|---|
| M13 | Key Distribution & Kerberos | KDC, flat/hierarchical, session keys · Needham-Schroeder · Kerberos AS/TGS/server, 6 messages · v4 vs v5, realms |
| M14 | Diffie-Hellman & PKI | DH + man-in-the-middle · Station-to-Station · public-key distribution → CA, X.509, renewal, revocation, CRL, delta CRL · PKI duties, trust model, certificate chain |
| M15 | Malicious Software | taxonomy, trapdoor, logic bomb, Trojan, zombie · viruses + types + e-mail virus · worms, Melissa vs ILOVEYOU, Stuxnet |
| M16 | Firewalls & IDS | firewall functions + limitations · packet filter (rule table), application gateway, circuit-level, stateful · bastion host, DMZ, multi-homed · IDS components, firewall vs IPS vs IDS, statistical vs rule-based |
| M17 | E-mail Security | PGP services + flows · compression order + Radix-64 · message format, key rings, trust & legitimacy · MIME + S/MIME |
| M18 | SSL/TLS | web security approaches + SSL stack · session vs connection, master secret, key material · record, change-cipher-spec, alert · handshake 4 phases |
| M19 | IPSec & SET | transport vs tunnel · AH vs ESP · SET entities, working, dual signature |

### M20 — PYQ & Exam Room (§5–§8)
PYQ map · guess papers · numerical practice room · diagram practice room · traps sheet · cheat sheet · last-24-hours plan · final Exam-Ready test.

**Coverage rule:** every slide of Term2.pdf and Term3.pdf maps to a lesson, and the build test checks it.
Term 1 follows the standard syllabus (Stallings / Forouzan chapters), because no Term 1 slides were given.

---

## 5. PYQ system (the core of exam readiness)

### 5.1 Source & honesty rules
- Past end-semester papers in Cryptography & Network Security / Information Security, collected from many
  universities' public question-paper archives, plus any papers the owner sends. Target: **at least 40 papers from
  at least 8 universities across 2017–2025**.
- University names are **stored internally only** (for de-duplication) and **never shown**. Students see:
  "Asked in 23 of 40 papers · last asked 2025".
- Every chance number is a real count. **No "100% guaranteed" wording.** The strongest label is
  "Almost certain", and it is only used when the count supports it.

### 5.2 How questions are processed
1. Extract every question with its marks (2/5/10, or other marks mapped to the nearest).
2. **Merge wording variants into one canonical question.** For example, "Explain Kerberos", "Describe Kerberos v4
   authentication dialogue" and "How does Kerberos work? Draw the diagram" all become *"Explain the working of
   Kerberos with a neat diagram"*.
3. Tag each one with topic → module/lesson, type (theory / numerical / diagram / compare / short note), and marks.
4. Count: in how many papers it appeared, at which marks, and the last year it was seen.

### 5.3 Chance tiers (shown as a coloured tag on every PYQ)
**Done (2026-11-18):** 32 end-semester papers from 8 universities (2017–2026) analysed →
`backend/src/data/cnsCourse/pyqAnalysis.ts` (58 topic families; universities stored only as U1–U8).
No topic reached 70% (top: RSA numerical, 22/32 = 69%), so the "Almost certain" label would be
untrue. The tiers are named for what the count says:

| Tier | Rule (share of analysed papers) |
|---|---|
| 🔴 Asked in most papers | ≥ 50% |
| 🟠 Asked often | 30–49% |
| 🟡 Asked sometimes | 15–29% |
| ⚪ Rare | < 15% |

Top of the list: RSA numerical 69% · IPSec 59% · Firewalls 59% · MAC 56% · Diffie-Hellman 56% ·
Digital signature 53% · Euclid/inverse 53% · Malware 50% · Symmetric vs asymmetric 50% · Attacks 50%.
Corpus to grow towards 40+ papers; counts are regenerated by script, never typed by hand.

### 5.4 What the student sees
- **Topic PYQ page** (inside every lesson + the full list in M20): every question asked from this topic,
  its tier, "asked in X of N papers", the marks it usually carries, and a **model answer at exactly that marks level**.
- **Topic weightage chart**: average marks per paper from each module, so the student knows where the marks are.
- **Repeat list**: the questions that come almost every time ("Must-do 30").
- **Numerical bank**: every numerical that has appeared (RSA with the given p, q; DH; Hill; Playfair; CRT…), solved.
- **Lesson link**: every PYQ opens the lesson that teaches it, and every lesson shows its PYQs.

### 5.5 Expected high-frequency topics (to be confirmed by the count)
From the standard syllabus, these usually repeat: RSA numerical, Diffie-Hellman + MITM, DES round/structure,
AES transformations, Kerberos, X.509, SSL handshake, IPSec AH/ESP + modes, firewall types, PGP services,
digital signature/DSS, hash vs MAC, HMAC, Playfair/Hill numericals, CRT/Euler numericals, block cipher modes,
SET dual signature, viruses vs worms, IDS. The final list comes **only** from the real counts.

---

## 6. Guess papers

**3 guess papers**, each a full paper in the standard pattern (§8.1), with full solutions.

Build rules (measured, and printed on the paper's cover):
- **≥ 60% of the marks** come from 🔴 Almost-certain + 🟠 Very-likely questions.
- Every module with weightage ≥ 5% appears at least once.
- At least 2 numericals (RSA/DH-type plus a classical cipher) in each paper.
- The 3 papers overlap only on 🔴 questions; everything else differs, so doing all 3 covers ~90% of the repeat bank.
- The cover line reads, for example: *"68% of this paper's marks come from questions asked in 45%+ of past papers."*

Each guess paper comes in 3 forms:
1. A timed attempt (3 h), with the descriptive part self-marked against a marking scheme.
2. A solved paper (model answers + diagrams).
3. A 1-page "if you have only 2 hours" version: the 🔴 questions only.

---

## 7. Traps sheet (slide/book errors + classic confusions)

Slide errors found by recomputing every example by hand:
| Slide | Wrong | Right |
|---|---|---|
| T2 ElGamal figure | second ciphertext labelled C1 | **C2** = (e2ʳ·P) mod p |
| T2 Example 9.53 | x = 4 mod 7 | exponents work mod p−1 → x ≡ 4 (mod **6**) |
| T2 SHA-512 Wₜ | SHR = "left shift" | **right** shift, zeros on the left |
| T2 SHA-512 round | "512-bit input block" | **1024-bit** block |
| T2 birthday table, row 3 | 1 − e^(k(k−1)/2N) | 1 − e^(**−**k(k−1)/2N) |
| T2 DSS | 1 ≤ r ≤ q | 1 ≤ r ≤ **q−1** |
| T3 DH example | 7¹⁸ mod **35** | 7¹⁸ mod **23** = 18 |
| T3 Radix-64 "new" | 101010 = 38 → m → kZmI | 101010 = **42 → q → kZqI** |
| T3 ServerHello | "Client random number" | **Server** random number |

Verified correct: RSA (5, 7), ElGamal (11, 2, 3, 4, 7) → (5, 6) → 7, DH → 21 / 4 / 18, the Z7* log tables, GF(5), Z10* roots.

Classic confusions (each gets a 2-line "how to tell them apart"): weak vs strong collision · MAC vs hash vs signature ·
sender's vs receiver's keys · transport vs tunnel · AH vs ESP · virus vs worm vs Trojan · IDS vs IPS vs firewall ·
session vs connection (SSL) · introducer vs certificate trust · confusion vs diffusion · ECB vs CBC.

---

## 8. Assessments

### 8.1 Paper pattern used everywhere (common to all universities)
| Section | Questions | Marks |
|---|---|---|
| A — Short | 10 compulsory × 2 | 20 |
| B — Medium | attempt 6 of 8 × 5 | 30 |
| C — Long | attempt 5 of 7 × 10 | 50 |
| **Total** | 3 hours | **100** |

### 8.2 Assessment ladder
| Level | What | Size | Grading |
|---|---|---|---|
| Start test | Finds weak modules → personal order | 30 Q, 20 min | auto |
| Quick check | End of every lesson | 5 Q | auto |
| Module test | After each module; 30% recall · 40% apply · 30% hard traps | 20 Q, 25 min, pass 60% | auto |
| Numerical practice | Fresh RSA/ElGamal/DH/DSS/CRT/Euler/Hill/Playfair/Radix-64/padding problems, answers computed by code | unlimited | auto + full worked solution |
| Long-answer practice | 2/5/10-mark questions per topic | ~150 | self-mark against a point-wise marking scheme |
| Part test | After Term 1, Term 2, Term 3 | 40 Q + 3 written, 60 min | auto + self-mark |
| Mock papers | 3 full papers in the §8.1 pattern | 100 marks, 3 h | auto (objective version) + self-mark (written) |
| Guess papers | §6 | 3 | same |
| **Final Exam-Ready Test** | Gate for the certificate (§9) | 60 Q, 75 min, fullscreen secure mode | auto, pass ≥ 70% |

The Final test is fully auto-graded: MCQ, typed numeric answers, step ordering, "which diagram label is
wrong", and "pick the correct 5-mark answer". Self-marked work never decides the certificate, because it can be gamed.
Retake after 24 h; questions are drawn fresh from a pool of ~300.

Every test ends with a full answer review (`AnswerReview.tsx`): why each answer is right, and the lesson link.

### 8.3 Readiness meter
The course page shows **"Exam readiness: 72%"**, a weighted score of module tests, numerical accuracy,
PYQ coverage (🔴 questions practised) and the mocks. Each weak module shows a "fix this next" button.
The student can enter their own exam date to get a countdown and a daily plan (no university needed).

---

## 9. Certificate of Exam Readiness + LinkedIn

**To earn it:**
- All 65 lessons completed
- All 19 module tests ≥ 60%
- At least 1 mock paper and 1 guess paper attempted
- Final Exam-Ready Test ≥ 70%

**Certificate text:**
> **Certificate of Exam Readiness**
> This certifies that **[Name]** has completed *Cryptography and Network Security — Complete Exam Preparation*
> on TiEEdu, covering 20 modules, PYQ analysis and full mock papers, and has passed the Final Exam-Ready Test
> with **[score]%**. **[Name] is ready for the exam.**
> Serial · date · QR + verify link

It reuses the existing signed certificate system (`lib/certificate.ts`: Ed25519 signature, public verify page, revocable).

**LinkedIn step (the final step of the course):**
1. **"Add to LinkedIn profile"** button: LinkedIn's *Add license or certification* link, pre-filled with the
   certificate name, TiEEdu as the issuing organisation, the issue date, the serial and the verify URL.
2. **"Post on LinkedIn"** button: opens a LinkedIn post with the text pre-filled, and a copy button for the text
   with tags: *"I just earned my Certificate of Exam Readiness in Cryptography and Network Security from @TiEEdu …
   #Cryptography #NetworkSecurity #CyberSecurity #TiEEdu"*, plus the verify link.
3. **Unlock rule** (the "push"): the certificate is issued and can be verified at once, but the **PDF download and the
   "Exam Ready" badge on the student's TiEEdu profile unlock only after the student pastes their LinkedIn post link**.
   The link is checked to be a real LinkedIn post URL.
   - Limit, stated honestly: we can check that it is a LinkedIn post link, but we cannot read the post to confirm the
     @TiEEdu tag (LinkedIn does not allow that without its partner API). So the tag is strongly prompted, not verified.
   - The certificate is never held back from verification. Only the download and the badge wait.

---

## 10. M20 — PYQ & Exam Room (final module)

| Lesson | Content |
|---|---|
| L20.1 PYQ map | All PYQs by module/topic with tiers, the weightage chart, and the Must-do 30 |
| L20.2 Numerical room | Every numerical type, with 1 solved example + unlimited fresh practice |
| L20.3 Diagram room | 30 must-draw diagrams: draw on paper → reveal the labelled version → tick the label checklist |
| L20.4 Traps sheet | §7 |
| L20.5 Guess papers 1–3 | §6 |
| L20.6 Mock papers 1–3 | §8 |
| L20.7 Cheat sheet | 2 pages (print-ready PDF): every formula, number, table and acronym; a mini-diagram for each protocol |
| L20.8 Last 24 hours | Hour-by-hour plan · the 🔴 list · "write these 10 answers once tonight" · the 15-minute morning-of-exam card |
| L20.9 Final Exam-Ready Test → Certificate → LinkedIn | §8.2, §9 |

Also: **revision cards** (one per lesson, 5 points + 1 diagram), with a "flip only my weak cards" mode.

---

## 11. Videos

- Per lesson: 1 English + 1 Hindi, with "watch mm:ss–mm:ss" and "this video skips: …".
- Channels shortlisted for this syllabus: Christof Paar (Intro to Cryptography lectures), Neso Academy,
  Computerphile, Gate Smashers, 5 Minutes Engineering, Abdul Bari (number theory), Chirag Bhalodia.
- Every link is checked with `verifyVideoReachable()` and watched before seeding. IDs are never guessed;
  a slot stays empty rather than holding a weak video.
- **As built (2026-11-18):**
  - Links are optional `video_link` blocks placed after the revision card. A lesson's `lesson.video` would make a 90% watch compulsory.
  - Each lesson has 1–4 links (English + Hindi). Paar's lectures are listed as "full lecture".
  - Every id was resolved through YouTube oEmbed, and its title and channel were matched to the topic. The data is in `cnsCourse/videos.ts`.
  - Gaps:
    - No timestamps, because nobody has watched the videos to mark them.
    - Some lessons have English only: M10.4, M11.1, M13.2, M14.2, M18.2.
    - Some lessons have Hindi only: M16.1–16.3, M17.4, M18.3, M19.2, M19.3.

---

## 12. Build phases

| Phase | Work |
|---|---|
| P1 | Skeleton: course record (free), cover SVG, module/lesson stubs, overview page in points |
| P2 | **PYQ collection + analysis**: papers → canonical questions → counts → tiers (internal sheet `cns-pyq-analysis.json`, no university names in student-facing data) |
| P3 | Term 1 content (M1–M6) |
| P4 | Term 2 content (M7–M12) |
| P5 | Term 3 content (M13–M19) |
| P6 | Assessments: quick checks, module tests, numerical generator (answers re-verified by a second script), long answers + marking schemes, part tests |
| P7 | M20: PYQ pages, guess papers (built from P2 counts), mocks, cheat sheet PDF, traps, last-24h, revision cards |
| P8 | Final test + certificate text + LinkedIn add/post/unlock flow |
| P9 | Videos (search → watch → timestamp → oEmbed check) |
| P10 | QA: `test:cns` (every slide mapped, every numerical recomputed, mermaid parses, answer positions shuffled, no university names in any student-facing string), `next lint`, browser check on phone/desktop, light/dark |

## 13. Questions for the owner
1. **PYQ papers**: do you have past papers to send? If not, I will collect them from public university
   question-paper archives (shown anonymously). More papers make the chance numbers stronger.
2. **LinkedIn**: the exact TiEEdu LinkedIn company page (for the @tag and the "issuing organisation" on Add-to-profile).
3. **Unlock rule** in §9 (PDF and badge wait until the LinkedIn post link is pasted): OK as written?
