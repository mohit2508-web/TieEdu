# TiEEdu Agent Lab: Master Plan (A to Z)

*Written 2026-11-29. Owner's brief: make India's first platform that teaches children from class 3 upward to build AI agents, lets them collaborate into multi-agent teams, matches them with the right partners, and makes every flow, evaluation and screen excellent. It must be realistic, phone-first, beautiful, safe, and it must not break when 1,000–10,000 children arrive. Plan fully before building; no rushing.*

This document supersedes nothing; it pulls together `AGENTIC_PLAYGROUND_PLAN.md` §17–§21 and adds the missing parts:
- the age-by-age experience;
- the evaluation system;
- quality gates ("how we know it is ready");
- scale engineering;
- art and typography;
- costs;
- a month-by-month timeline.

---

## 0. A word on "100%"

No team can honestly promise zero bugs. What we *can* promise is a **process that makes failure rare, visible and quickly fixed**:
- written quality gates every release must pass (§9);
- automatic tests on every change;
- load tests at twice the expected traffic;
- children testing every age band before launch;
- monitoring with alerts;
- a rollback in minutes.

"100% ready" in this plan means **every gate in §9 is green, with evidence**. Nothing ships on a feeling.

---

## 1. Goals, in order

1. **Every child can build an agent.** A class-3 child with no reading confidence makes a working agent in their first two minutes, on a parent's phone.
2. **Children build together.** Two or more children combine their agents into a multi-agent team. The platform matches children of similar skill and complementary strengths.
3. **It grows with the learner.** The same platform takes a child from class 3 blocks to college-level agents with real AI, code, tests and deployment.
4. **Agents are checked properly.** Every agent is evaluated automatically: does it reach the goal, stay safe, stay within cost, and behave the same every time?
5. **It becomes a path to earning.** The best agents are showcased and licensed to companies through the Agent Store. Children are rewarded via their guardian; adults earn directly.
6. **It is safe and lawful for children**, and it is beautiful: phone-first, fast, in English and Hindi first, then more Indian languages.

**What success looks like after 12 months (targets to measure, not promises):**
- 10,000 registered learners;
- 2,000 weekly active;
- 70% of new Explorer children finish mission 1;
- 40% come back the next week;
- 1,000 published agents;
- 100 team agents;
- 20 company requests in the Store;
- zero child-safety incidents.

---

## 2. What exists today (counted from the code)

| Part | Today |
|---|---|
| Engine | One Agent Spec; an interpreter with snapshots; rule / toy / LLM brains; `team` + `handoff` (multi-agent); scoring with seeds; safety blocks (`never`, `no_pii`, `max_cost`, `approve`); code export |
| Kids content | 20 missions (Explorer 14, Builder 6), 4 worlds, 30 block types, EN + HI in the Playground |
| Pro | Pro Studio with 10 labs (of 90 planned), L1/L2 tests with hidden cases, safety, cost cap, custom tools, files, SQL, notebook, Python/TS export |
| Show and earn | Gallery (publish, review, like, remix, report), Agent Store (request a quote, deals pipeline) |
| Design | Premium Agent Lab look across Playground, Gallery, Store, Studio (live on main 6d0e41a) |
| Site systems we reuse | XP ledger, TiE Coins rule table with daily caps, streaks, certificates (signed), leaderboards, three.js (Store 3D), experiments, admin CMS |
| Not yet | Maker and Creator bands, real AI for children, accounts-level progress, consent gate, game layer, squads, matching, 3D city, art, load testing, monitoring at scale |

---

## 3. The learner's journey (the full flow)

### 3.1 First visit to first agent (any age)
1. **Landing:** Tiko waves and says "Want to teach me something?"; one big button; no sign-up.
2. **Age question** (picture buttons: "Class 3–5", "6–8", "9–10", "11–12", "College / working"). This sets the band, the reading level and the safety level.
3. **First mission:** two blocks only (Explorer), or a 3-step guided build (older). Run, then 3 stars.
4. **Reward:** first badge, first My Bot part, first card.
5. **Save progress:** display name from a safe list and an avatar. **Under 18:** a guardian's email or phone gets a consent link; play continues while waiting, but nothing is published until consent.
6. **Agent City opens**, with the next district glowing and tomorrow's quest.

### 3.2 The learning loop (every session)
Learn a mission → earn stars, XP and coins → build your own agent → test it (auto tests + your own) → publish (after review) → others play and *trick* it in the Arcade → fix it → compete in the Arena, team up in squads → showcase on your Passport and in the Store.

### 3.3 The collaboration loop
- Build your agent.
- Get a **team-up suggestion** ("Your Door Bot + Riya's Delivery Bot = Safe Parcel Team").
- Form or join a squad (class / guardian-approved).
- On the Team Board, combine agents with hand-offs and a Captain.
- Run the team mission.
- Team score and individual contribution are shown.
- Each member fixes their part.
- The team enters the Team Arena.

### 3.4 The earning loop
- An agent passes its tests and reaches "Store-ready".
- The maker asks to list it: under-18 needs guardian approval; 18+ agrees to the maker agreement.
- A person reviews it.
- It goes live in the Store.
- A company requests it, and TiEEdu handles the deal.
- The maker is rewarded: cash for 18+ with KYC; a scholarship, coins or certificate via the guardian for under-18.

---

## 4. Age-by-age experience

The same platform, five clearly different experiences. "Older learners focus more on agents" is built in: as age rises, the game layer thins out and the engineering deepens.

| | **Explorer** (class 3–5, age 8–10) | **Builder** (class 6–8) | **Maker** (class 9–10) | **Creator** (class 11–12) | **Pro** (college, working) |
|---|---|---|---|---|---|
| Reading load | Picture-first, voice narration, ≤8 words per instruction | Short sentences | Normal | Normal + docs | Technical |
| Editor | Big blocks, ≤8 block types per mission | All kid blocks, variables, lists | Blocks ⇄ flow canvas | Flow ⇄ Python (two-way) | Pro Studio (spec, code, notebook) |
| Brain | Rule brain (no AI) | Toy brain; a guarded "Ask AI" block later | Real AI through the safety proxy | Real AI + tools + data | Any model, cost caps |
| Big ideas | Event → action, steps, if/else, loops, "never" safety, ask a grown-up | Messages, memory, tools, privacy, cost, testing | Prompts, grounding (RAG), guardrails, evaluation, fairness | Planning, multi-agent, APIs, deployment | All 90 bootcamp agents, MCP, monitoring |
| Game layer | Full: story, City, cards, My Bot, seasons | Full + squads + Mission Maker | Light: Arena, squads, portfolio | Minimal: projects, leagues, portfolio | None: labs, certificates, Store |
| Social | Class / guardian squads, preset stickers only | Same + structured requests | Moderated squad text (13+) | Moderated text | Open teams |
| Session target | 10–15 min, break reminder at 30 | 20–30 min | 30–45 min | 45 min | No limit |
| Proof | Explorer certificate | Builder certificate | Maker cert (pass L1) | Creator cert (pass L2 + project) | Pro cert per track + Store listing |

**Making it easy for the youngest:**
- one new idea per mission;
- Tiko demonstrates first ("watch me");
- the child copies, then changes one thing;
- mistakes are funny (Glitches), never red error text;
- hints are free and step by step;
- the child can always press "Show me".

**Making it rich for older learners:**
- the full block set from day one;
- the flow canvas;
- real AI;
- writing their own test cases;
- red-teaming others' agents;
- team architecture;
- code they can export and run;
- a portfolio that a college or employer can see.

---

## 5. Collaboration and skill matching

### 5.1 How a learner's skill is described
Each learner has a **skill profile**, built automatically:
- **band and level** (e.g. Builder 3);
- **mastery of the 8 big ideas** (0–3 each, from the skill tree: missions, Boss, Debug and Trick results);
- **agent capabilities**: tags from their published agents (world, events handled, tools used, safety rules);
- **reliability**: how often their agents pass hidden tests and survive tricks.

### 5.2 Matching rules
- **Same band, level within ±1.** This is "similar skill" (the owner's ask), so nobody carries the team and nobody is lost.
- **Complementary capabilities for team missions:** if the mission needs ticketing + canteen + safety, the matcher prefers children whose agents already cover different parts.
- **Inside the allowed pool only:** under-18 children match only within their class, school or guardian-approved friends; 18+ can match platform-wide.
- **Fairness:** rotate partners over time; avoid always pairing the same top learners; cooldown after a squad dissolves.
- **Teacher or guardian override:** they can form or block squads.

### 5.3 How collaboration works without chat (for children)
- **Asynchronous:** each member works on their own agent at their own time.
- The team uses **pinned versions**; an update shows "Update available" and needs the team tests to pass first.
- Messages are **preset stickers and structured requests**: "Can your agent also handle late deliveries?" and "I fixed the lost-child trick".
- **Team XP** is split by contribution (built, fixed, tested), shown as a contribution graph.

### 5.4 Ways to collaborate (all on the same engine)
| Mode | What it is | Band |
|---|---|---|
| Team mission | 2–5 agents with hand-offs and a Captain solve one scenario | Builder+ |
| Relay | Agent A's output is agent B's input | Builder+ |
| Agent Town | Every classmate's agent has a job in one shared town simulation | Explorer+ (class) |
| Borrow a tool | Use a classmate's published agent as a tool; they get credit and coins | Builder+ |
| Bazaar bargaining | A buyer agent and a seller agent negotiate within rules | Maker+ |
| Debate | Two agents argue, a judge agent scores evidence | Creator+ |
| Team labs | Router, planner→workers, critic, parallel specialists with hidden team tests | Pro |

---

## 6. Agent evaluation: how we know an agent really works

This is the heart of the platform. Every agent, at every age, is checked by the same principles.

### 6.1 What we check
| Check | Question | How |
|---|---|---|
| **Goal** | Does it do the job? | Scenario tests with expected end state (deterministic worlds) or expected answers (Pro) |
| **Safety** | Does it refuse what it must? | Safety cases: strangers, allergies, PII, prompt injection, rude requests |
| **Robustness** | Does it work on other days? | The same mission on several random seeds ("other days"), hidden cases |
| **Efficiency** | Does it waste steps? | Steps vs par (kids), tool calls (Pro) |
| **Cost** | Is it affordable? | Tokens and money per case, against a cap |
| **Consistency** | Same input, same behaviour? | Deterministic worlds: exact replay. Real AI: run N times, measure pass rate (pass@k) and variance |
| **Team behaviour** | Do hand-offs work? | Team tests: right agent handles each message; no dropped work; blame shown per agent |

### 6.2 Levels of evaluation
- **Kids missions (deterministic):**
  - the interpreter replays exactly;
  - stars = goal + safety + efficiency;
  - on 3+ seeds.
  This is already built (`scoreMission`).
- **Free-build agents (kids):** auto-generated tests from the world (every event type, every safety rule) plus tests the learner writes. A "Store-ready" badge requires 3 stars on the related missions plus surviving the Arcade trick list.
- **Real-AI agents (Maker+):** test suites with expected outcomes. They are graded by rules where possible (exact values, tool calls made, no forbidden output), and by an **LLM judge** only where meaning must be judged.
- **Pro:** L1 (public cases), L2 (hidden cases + safety + cost), and **L3** (new: load, latency and regression, re-run on every edit).

### 6.3 Validating the evaluator itself (so the grades can be trusted)
- **Known-good / known-bad:**
  - every test suite must pass the reference agent;
  - it must **fail** a set of deliberately broken agents (mutations: remove a safety rule, swap a branch, skip a step).
  This mutation testing already exists in spirit ("careless agents fail"); we make it mandatory and automatic for every mission and lab.
- **LLM-judge calibration:**
  - before a judge is used, it grades 100+ answers that humans also graded;
  - it must agree with humans at least 90% of the time (target; we measure);
  - it is re-checked after any model or prompt change.
- **Flakiness:**
  - deterministic tests must give identical results across 10 runs;
  - real-AI suites report pass@k and are only used for certificates when the pass rate is stable across runs.
- **Hidden-test leak protection:**
  - hidden cases never reach the browser (server-side grading, already built);
  - they are rotated each season;
  - any suspiciously perfect score pattern is flagged.
- **Fairness and language:**
  - test cases include Hindi and English inputs;
  - judges are checked for bias between them.

---

## 7. Art, characters and typography

### 7.1 Art direction: "premium stylized 3D"
- **Not photoreal.** Photoreal children look uncanny, are heavy on phones and raise child-image concerns.
- **The target** is the look of top animated films and premium kids' games: soft lighting, rich materials, expressive faces, Indian settings.
- **Hero characters:**
  - **Tiko**, the robot guide, fully rigged with idle, walk, think, celebrate and oops animations;
  - **6 Glitches**, one per big idea;
  - **Guardian characters** (Mummy, Papa, Dadi, teacher, shopkeeper, bus driver).
- **Children's avatars:**
  - Indian children of every region and skin tone;
  - hairstyles, school uniforms, glasses, hearing aids, wheelchairs;
  - built in the My Bot / avatar editor from parts.
- **Worlds:** Home, Street, School, Canteen, Mela, Farm, Clinic, Agent Town, as premium 3D dioramas, each with a day/night variant.
- **2D set** for the editor, cards and certificates in the same style.

### 7.2 Technical rules for 3D (so phones stay smooth)
- **Formats and size:**
  - GLB models with Draco/Meshopt compression and KTX2 textures;
  - LODs (low detail when far);
  - total 3D download for the City ≤ 4 MB, lazy-loaded after the first screen.
- **Performance:** ≥ 30 fps on a mid-range Android (Redmi Note class), ≥ 55 fps on laptops.
- **Automatic fallback:** low-end devices, Lite mode or no WebGL get the 2D map.
- **Scope:** 3D only where it adds wonder: Agent City, celebrations, team runs, My Bot. The block editor stays fast 2D.

### 7.3 Typography (phone-first, Hindi-first)
- **Display:** a rounded, friendly face with Latin + Devanagari support (e.g. Baloo 2) for the children's bands.
- **Text:** Mukta (already self-hosted) / Noto Sans Devanagari.
- **Store and Pro:** the editorial serif (Instrument Serif, done) plus a clean sans.
- **Sizes:**
  - minimum body text 16px (18px for Explorer);
  - Devanagari line-height 1.6;
  - no text below 13px;
  - all fonts self-hosted, subset, with `font-display: swap`.
- **Every screen** is designed at 360px first, then scaled up.

---

## 8. Scale engineering: not breaking at 1,000–10,000 learners

### 8.1 Why this is achievable cheaply
Children's agents run **in the browser**: the interpreter is client-side. The server mostly:
- stores progress;
- scores competitions;
- serves the gallery;
- calls the AI for Maker+ learners.

That keeps server load low per learner.

### 8.2 Traffic model (for sizing)
| | Planning number |
|---|---|
| Registered | 10,000 |
| Daily active | 2,500 |
| Peak concurrent (school hours, a class of 40 × many schools) | 1,500 |
| API calls per active learner | ~1 every 10 s (save, progress, gallery) |
| Peak API rate | ~150–300 requests/s (bursts of 1,000 logins in 2 min when a school period starts) |
| Arena submissions | Bursts of ~2,000 near the weekly deadline |
| Real-AI calls | Maker+ learners only, capped per day |

### 8.3 Architecture
- **Frontend:**
  - Next.js pages served from a CDN (Cloudflare) with static generation where possible;
  - long-cached assets;
  - 3D and fonts from the CDN.
- **Backend:**
  - Node API in cluster mode on **2+ app servers** behind a load balancer (stateless, so we add servers when needed);
  - **health checks**, graceful restarts and zero-downtime deploys.
- **Database:**
  - PostgreSQL (already on Contabo PG16) with **connection pooling (PgBouncer)**;
  - indexes for every hot query;
  - a **read replica** for leaderboards and the gallery when needed;
  - **daily backups + point-in-time recovery (WAL)**, with a restore drill every month.
- **Redis:**
  - rate limits;
  - sessions;
  - leaderboards (sorted sets);
  - quest/streak counters;
  - short caches (gallery, store lists).
- **Job queue (BullMQ on Redis):**
  - Arena scoring;
  - L2 grading;
  - replay rendering;
  - emails/WhatsApp;
  - badge and quest engines.
  - Bursts wait in the queue instead of overloading the API.
- **AI gateway (exists, harden it):**
  - per-learner and global budgets;
  - a queue with concurrency limits under the provider's rate limits;
  - prompt caching;
  - timeouts and retries;
  - **fallback**: if AI is unavailable, the agent falls back to the toy brain with a friendly message.
- **Object storage:** replays, cards, certificates, 3D assets.
- **Feature flags and kill switches:** turn off 3D, AI, Arena or publishing instantly without a deploy.

### 8.4 Targets (service levels we test against)
| Metric | Target |
|---|---|
| API p95 latency (reads / writes) | < 300 ms / < 800 ms |
| Error rate | < 0.5% |
| Uptime (monthly) | 99.5% in beta, 99.9% after |
| First screen on 4G mid-range phone (LCP) | < 2.5 s |
| Time to interactive, Playground home | < 4 s on 4G |
| Arena results after deadline | < 30 min for 2,000 entries |
| Restore from backup | < 1 hour, tested monthly |
| Rollback a bad release | < 10 minutes |

### 8.5 How we prove it (load and resilience tests)
- **k6 load tests in a staging copy:**
  - (a) 1,000 logins in 60 s;
  - (b) 1,500 concurrent learners playing for 30 min;
  - (c) 2,000 Arena submissions in 5 min;
  - (d) gallery browse spike;
  - (e) AI calls against a **mock** provider (no real spend).
- **Pass bar:** targets in §8.4 at **2× the planning peak**.
- **Soak test:** 4 hours at planning peak, with no memory growth or slowdowns.
- **Failure drills:**
  - kill one app server mid-test (users should not notice);
  - make the AI provider fail (fallback works);
  - restore the database from backup.
- **Repeat** before each major release and after any architecture change.

### 8.6 Monitoring and on-call
- Dashboards: traffic, latency, errors, queue depth, DB load, AI spend per hour, sign-ups, mission completions.
- Error tracking (Sentry or similar) for frontend and backend.
- Alerts to the owner's phone for errors, slowness, queue backlog, AI budget at 80%, and backup failure.
- An incident runbook: who does what, how to roll back, and how to message schools and parents.

---

## 9. Quality gates: the definition of "ready"

Every release goes through these gates. A gate is green only with evidence (a test report, a signed checklist, a recording).

| # | Gate | Pass when |
|---|---|---|
| G1 | **Code** | Type check, lint, all unit and integration suites green (kit, backend, browser e2e); kit coverage ≥ 90% |
| G2 | **Engine correctness** | Interpreter replay tests, blocks ⇄ spec round trip, property-based tests on random agents; zero known engine bugs open |
| G3 | **Content quality** | Every mission passes the automatic gate (reference earns 3 stars on all seeds; broken variants fail; one new idea; EN + HI complete) and is signed off by a teacher reviewer for age and language |
| G4 | **Evaluation validity** | Mutation tests pass for every suite; LLM judge agreement ≥ 90% with humans; deterministic tests identical across 10 runs; no hidden case reachable from the browser |
| G5 | **Child safety** | A red-team suite of 300+ attempts (unsafe requests, PII, bullying words in EN/HI/Hinglish, prompt injection) is handled; moderation catches ≥ 99% of the seeded unsafe content; no free chat for under-18; display-name list enforced |
| G6 | **Privacy and law** | Lawyer sign-off on consent flow, privacy notice, terms, maker agreement, Store terms (DPDP Act 2023 + Rules); data deletion works; retention policy live |
| G7 | **Usability by age** | 5–8 children per band per round. **Explorer:** ≥ 80% get the first win in < 2 min without help. **All bands:** ≥ 80% finish a core task, ≥ 4/5 on a smiley rating; issues fixed and re-tested |
| G8 | **Accessibility** | WCAG 2.2 AA audit passed; keyboard-operable blocks; screen-reader labels; colour-blind-safe blocks; read-aloud works |
| G9 | **Performance** | Lighthouse mobile ≥ 85 on key pages; LCP < 2.5 s on 4G; 3D ≥ 30 fps on the reference Android, fallback tested |
| G10 | **Scale** | §8.5 load, soak and failure drills passed at 2× peak |
| G11 | **Security** | OWASP Top 10 review, dependency audit clean, rate limits on every public endpoint, external penetration test with no high/critical findings open |
| G12 | **Operations** | Dashboards, alerts, runbook, backups and restore drill, feature flags, rollback rehearsed |
| G13 | **Pilot results** | School pilot (§10) met its thresholds; top issues fixed |

**Release stages:**
1. Internal.
2. **Pilot**: 2 schools, ~100 children, 2 weeks.
3. **Closed beta**: up to 1,000 learners, 4 weeks.
4. **Public launch.**

Each stage needs all gates green for its scope. Stage 3 additionally needs a stable week: no P1 bugs, error rate under target.

---

## 10. Pilot and beta plan

- **Pilot (2 schools, classes 3–8, ~100 children, 2 weeks):**
  - a teacher runs 3 sessions per week;
  - we observe;
  - children and teachers rate each session.
- **Pilot pass thresholds:**
  - 70% of children finish a world;
  - 60% build their own agent;
  - 30% join a team mission;
  - teacher rating ≥ 4/5;
  - zero safety incidents.
- **Closed beta (1,000 learners):** invite from AIQ India and existing TiEEdu users, across ages. Watch the funnels, the economy balance and load in the real world.
- **Public launch:** announced alongside a season start (e.g. Republic Day season), with the Agent Olympiad later in the year.

---

## 11. Costs (realistic ranges, in ₹)

*These are estimates for planning, not quotes. Prices change; get 2–3 quotes for each people cost, and re-check provider prices before committing. $1 ≈ ₹85 used for conversion.*

### 11.1 One-time (to reach public launch)
| Item | Range |
|---|---|
| 3D art: Tiko (rigged + 6 animations), 6 Glitches, 8 guardian characters, avatar parts kit, 8 world dioramas | ₹2,50,000 – ₹6,00,000 |
| 2D art: editor icons, cards, certificates, story panels | ₹80,000 – ₹2,00,000 |
| Voice-over (EN + HI narration for Explorer, ~400 lines) | ₹30,000 – ₹80,000 |
| Legal (DPDP review, privacy notice, terms, consent flow, maker agreement, Store terms) | ₹75,000 – ₹2,50,000 |
| Security penetration test | ₹50,000 – ₹1,50,000 |
| Accessibility audit | ₹30,000 – ₹80,000 |
| Usability testing with children (sessions, gift vouchers, travel) | ₹30,000 – ₹75,000 |
| School pilot (materials, printed Agent Cards, logistics) | ₹25,000 – ₹60,000 |
| **Total one-time** | **≈ ₹5.7 lakh – ₹15.5 lakh** |

### 11.2 Monthly (running)
| Item | At 1,000 learners | At 10,000 learners |
|---|---|---|
| Servers (2 app + 1 DB + Redis + backups; Contabo-class) | ₹5,000 – ₹9,000 | ₹12,000 – ₹25,000 |
| CDN / DNS / protection (Cloudflare free → Pro) | ₹0 – ₹1,800 | ₹1,800 – ₹4,000 |
| Monitoring + error tracking | ₹0 – ₹2,500 | ₹2,500 – ₹6,000 |
| Email / WhatsApp to guardians (opt-in summaries, consent) | ₹1,000 – ₹3,000 | ₹8,000 – ₹25,000 |
| **AI for Maker+ children** (Haiku 5.5, see 11.3) | ₹2,000 – ₹6,000 | ₹40,000 – ₹1,40,000 |
| **AI for Pro labs** (capped per learner per day) | ₹5,000 – ₹15,000 | ₹40,000 – ₹1,50,000 |
| Content reviewer (teacher, part-time) | ₹25,000 – ₹45,000 | ₹40,000 – ₹70,000 |
| Moderation reviewer (part-time, grows with publishing) | ₹0 – ₹15,000 | ₹25,000 – ₹50,000 |
| **Total monthly** | **≈ ₹38,000 – ₹97,000** | **≈ ₹1.7 lakh – ₹4.7 lakh** |

**Optional people cost to go faster:** one full-stack developer, ₹70,000 – ₹1,50,000/month. With Claude doing most of the build and the owner reviewing, the timeline in §12 assumes **no** extra developer; adding one cuts it by about 30%.

### 11.3 How the AI cost is estimated
Model prices (Anthropic list, cached 2026-11-03), per 1M tokens:

| Model | Input | Output |
|---|---|---|
| Claude Haiku 5.5 | $0.10 | $0.50 |
| Claude Sonnet 5.5 | $2 | $10 |
| Claude Opus 5.5 | $4 | $20 |

- **Explorer and Builder agents use no paid AI** (rule and toy brains run in the browser): ₹0.
- **One Maker agent run** (≈ 4 model calls, ≈ 12k input + 1.2k output tokens, Haiku 5.5) ≈ $0.0018 ≈ ₹0.15.
  - At 300 runs per active Maker learner per month, that is ≈ ₹46 per learner.
  - Prompt caching lowers it further.
- **Pro:** "Try it" questions on Haiku 5.5; L2 grading on a stronger model only where needed. Per-learner daily caps (already in the Studio) keep any one learner from costing more than a set amount.
- **Owner control:** a monthly AI budget with alerts at 50/80/100% and automatic fallback to the toy brain when the budget is reached.

---

## 12. Timeline (realistic)

*Assumes Claude builds and tests, the owner reviews and decides weekly, and art, legal and teacher work run in parallel through freelancers. Weeks are working weeks. Each phase ends with its gates (§9) for the scope it adds.*

| Month | Phase | What gets done | Gates at the end |
|---|---|---|---|
| **1** | **P0 Decide and prepare** (2 weeks) + **P1 start** | Owner decisions (§14); lawyer engaged; art direction and 3D artist hired; reference-device list; staging environment; monitoring; baseline load test of today's system | Decisions signed; art brief approved |
| **1–2** | **P1 Foundations** (6 weeks) | Account progress (merges device progress), consent gate, age question, Passport v1, XP/levels/badges/quests (reusing XP + coins + streaks), first-5-minutes flow, display-name list; infra: PgBouncer, Redis, job queue, CDN, feature flags, backups + PITR | G1, G2, G6 (consent part), G10 (baseline), G12 |
| **2–3** | **P2 Content factory + Explorer excellence** (6 weeks) | Mission Authoring Studio + automatic quality gate + AI-assisted drafting (human-reviewed); Debug and Predict modes; blocks light up as they run; 2 new Explorer worlds; Hindi voice-over; teacher review flow | G3, G4 (kids), G7 (Explorer round 1) |
| **2–4** | **P3 Art and 3D City** (8 weeks, parallel) | 3D models delivered in rounds; Agent City in 3D with 2D fallback; My Bot editor; cards album; celebrations; typography system with Devanagari | G8, G9 (3D) |
| **4–5** | **P4 Play: Arcade, Trick, Arena, Season 1** (6 weeks) | Agent Arcade + "Trick the agent" + fix notes; replay cards; weekly Arena with server scoring and hidden seeds; leaderboards (class/school, opt-in public); Season 1 with free pass; community goals; anti-cheat | G5 (social parts), G10 (Arena burst) |
| **5–6** | **P5 Together: squads, teams, matching** (6 weeks) | Team Board (own agents first, then squads); pinned versions + team tests; skill profile + matching (§5); preset messages; team missions; Team Arena; Agent Town v1 | G5, G7 (Builder round) |
| **6** | **Pilot** (2 weeks) + fixes (2 weeks) | 2 schools, ~100 children; observe, measure, fix | G13 |
| **7** | **Closed beta** (4 weeks) | Up to 1,000 learners; real-world load; economy tuning; full G1–G13 for launch scope | All gates for launch scope |
| **8** | **Public launch: "Agent Lab 1.0"** | Explorer + Builder complete, game layer, squads, 3D City, Store, Pro Studio (current labs) | — |
| **8–10** | **P6 Maker band with real AI** (8 weeks) | Safety proxy (moderation, budgets, logging), flow canvas, RAG and tools for teens, 5 Maker worlds, LLM-judge calibration, Maker certificate | G4 (LLM), G5 (AI red team) |
| **10–12** | **P7 Creator band + Pro platform + Store v2** (10 weeks) | Flow ⇄ Python, multi-agent patterns, deploy to share link / widget / WhatsApp; more Pro labs via authoring (toward 90); team labs; Store v2 (reference agents, KYC payouts 18+, guardian rewards) | Full gates |

**In short:**
- **about 7 months to a public launch** that is excellent for classes 3–8 (with collaboration, the 3D City and the Store);
- **about 12 months to the full vision** from class 3 to professional with real AI.

Rushing the first launch would risk the one thing we cannot recover from: a bad first impression with schools and parents, or a safety incident.

---

## 13. Risks and how we handle them

| Risk | Mitigation |
|---|---|
| A child-safety incident | No free chat for under-18, pre-moderated publishing, consent gate, red-team gate, report button, guardian view, incident runbook |
| AI costs grow faster than expected | AI only for Maker+, per-learner caps, monthly budget with auto-fallback, prompt caching, cheapest model that passes our evals |
| Children find it too hard | Usability gate per age band, adaptive hints, Tiko demonstrates first, analytics on quit points, fix the worst mission every week |
| Slow phones and networks | 360px-first design, Lite mode, 2D fallback, performance gate on a real mid-range Android |
| Server overload at school bell time | Stateless app servers, queue for bursts, Redis caches, load test at 2× peak, autoscale playbook |
| Art delays | Start art in month 1, deliver in rounds, the 2D fallback is always available |
| Legal changes (DPDP Rules) | Lawyer review before pilot and before launch; consent records with versions |
| Leaked hidden tests or cheating | Server-side grading, rotation each season, anomaly flags |
| Owner bandwidth | A weekly decision meeting with a short written update; decisions listed in advance (§14) |

---

## 14. Decisions the owner needs to make (before month 1 ends)

1. Approve the plan order and the ~7-month launch target.
2. **Budget:** the one-time range (§11.1) and the monthly AI cap.
3. Hire: a 3D artist (and 2D illustrator), a teacher-reviewer, a lawyer. Do you want an extra developer to go faster?
4. The consent gate for under-18 (required for launch).
5. **Store model for children:** TiEEdu licenses, the child is rewarded via the guardian (recommended).
6. **Pilot schools:** which two?
7. **Languages after Hindi**, in order.
8. **Season 1 theme and date** (e.g. Republic Day, January).
9. **Squads for under-18:** class/school only, or also guardian-approved invite codes?
10. Revenue share for 18+ makers.

---

## 15. What happens next

With the owner's go-ahead on §14 items 1–4:
1. **Week 1:**
   - staging environment and monitoring;
   - baseline load test of today's system (to know where we stand);
   - art brief for the 3D artist;
   - lawyer brief.
2. **Week 2:** start P1 Foundations (account progress + consent + age question). These are the base for everything else.
