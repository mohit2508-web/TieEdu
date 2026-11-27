# TiEEdu Agent Playground: Plan (v2)

Status: plan only, nothing built yet. v1 written 2026-11-26; v2 the same day adds the 90-agent Agentic AI Bootcamp list (9 tracks), the Pro Studio, sandbox labs, missing features and new phases.

**Goal**: make TiEEdu the first platform in India that teaches everyone, from class 3 to college and working professionals, to build AI agents. Learners start with simulation and drag-and-drop and grow into real code. The playground must be strong enough to build **every one of the 90 bootcamp agents** (§6). The best agents go to a **TiEEdu Agent Store**, where companies book them and TiEEdu implements them.

---

## 0. The idea in one picture

```
 LEARN ─────────────►  BUILD ──────────────────►  PROVE ───────────────►  EARN
 Missions + labs       Playground: blocks → flow   Hidden tests, AI judge,  Agent Store: companies
 class 3 → college     → code (one agent, 3 views)  red-team, certificate    book; TiEEdu implements;
                       Pro Studio + sandbox labs    portfolio                creator is paid
```

One agent, three views, like MakeCode's Blocks ↔ JavaScript ↔ Python:

| View | Who uses it | What it looks like |
|---|---|---|
| **Blocks** | Class 3–8 | Big coloured blocks that snap together (Scratch-style) |
| **Flow canvas** | Class 6 to college | Boxes and arrows: trigger → brain → tools → output |
| **Code** | Class 11 to professional | Python / TypeScript with a real LLM SDK |

All three views edit the same **Agent Spec**, so a learner can switch views and see the same agent written differently. That switch is how a child moves up to code.

---

## 1. What we learned from MakeCode (micro:bit)

Source: makecode.microbit.org docs, tutorials, courses and share pages. The editor UI was not captured, because the site renders in the browser. Do one hands-on pass before final UI design.

| MakeCode pattern | How we use it |
|---|---|
| Simulator beside the code, with clickable inputs | **Agent World** simulator (kids) and **sandbox labs** (Pro) beside the editor; learners fire events by hand |
| Blocks ↔ JS ↔ Python on one program | Blocks ↔ Flow ↔ Code on one Agent Spec |
| "Blocks to JavaScript" bridge course | "Blocks to Python" bridge unit in the Maker band |
| Tutorial cards: animated preview, video, "New? Start Here!" | Mission and lab cards with an animated preview, a 60-second video and a "Start here" ribbon |
| Unit template: Overview → Unplugged → Activity → Project → Standards | The same template (§4.3); Standards map to NEP 2020 / CBSE AI |
| Simulate first, then download to the real board | Simulate first, then **run for real**, then **deploy** (export, API, widget or Store) |
| Share tiers, QR, embed modes, Classroom / Teams | The same, plus LTI for colleges |
| Opening a shared project makes a copy; Report Abuse | Remix with credit; reports and moderation |
| Third-party kits | TiEEdu Agent Kit (§9) |
| Clear age labels | Every mission and lab has a band, a level and a time estimate |

What we do better: a story world instead of a board, graded agents instead of only running them, a path to earning (Store), and Hindi + English from day one.

Other websites the owner sends get the same analysis here.

---

## 2. What TiEEdu already has (reuse, do not rebuild)

| Existing piece | Where | Reuse for |
|---|---|---|
| Agent harness: test cases, sandboxes, tool-call logging, scoring, AI judge, cohort runs | `backend/src/fellowship/agentLab.ts`, `agentStore.ts`, `sandboxes.ts` | Grading every Pro lab; Store quality gate; the Sandbox SDK grows out of `sandboxes.ts` |
| LLM gateway with per-student budget and cost tracking | Fellowship phase 5 | The "real brain" for all playground agents |
| School platform (app router, en/hi, school admin, learn, verify) | `school-platform/` | Teacher and school side |
| Campus Track, Fellowship HQ (CRM, cohorts, certification bar) | `/track`, `/hq` | Running the bootcamp for colleges |
| CodeMirror editor + Piston runner, practice judge | `/practice` | Code view; running agent-written code; CSE Honours labs |
| Mock interview, skill tests | `/mock-interview`, `/skill-test` | Technical Interview Agent lab; band tests |
| TiE Coins + rewards store, payments, signed certificates | `/rewards`, `backend/src/payments`, `/verify` | Coins, kit sales, Store payments, certificates |
| Verified recruiters, anonymous candidates | `/talent`, E-rules | Store buyer verification, creator privacy |
| framer-motion, three.js | frontend deps | Animations; 3D robot lab |

---

## 3. The Playground (kids and beginners)

### 3.1 Screen layout

```
┌──────────────────────────────────────────────────────────────────────────┐
│ Mission 4: The Canteen Helper     ⭐⭐☆   [Blocks|Flow|Code]  ▶ Run  ⏸  ⏭ │
├───────────────┬───────────────────────────────┬──────────────────────────┤
│ STEPS (guide) │  EDITOR                       │  AGENT WORLD (simulator) │
│ 1 Add a       │  ┌ when a student orders ┐    │   🧒 "One samosa!"        │
│   trigger ✓   │  │ think: goal "serve"   │    │        ↓                 │
│ 2 Give it a   │  │ use tool: check menu  │    │   🤖 💭 "Is samosa in     │
│   tool  ←     │  │ if in stock → serve   │    │        stock? check..."  │
│ 3 Test it     │  └ else → say sorry     ┘    │   📋 menu ✓  → 🥟 served  │
│ 💡 Hint       │                               │  [Send event ▾] [Reset]  │
├───────────────┴───────────────────────────────┴──────────────────────────┤
│ TIMELINE  sense ▸ think ▸ tool:check_menu ▸ decide ▸ act ▸ ✓ goal met     │
└──────────────────────────────────────────────────────────────────────────┘
```

- **Steps panel**: a guided tutorial with three hint levels, then "show me".
- **Timeline**: every sense, think, tool and act step. Click a step to rewind the world. This is how kids learn debugging.
- **Run controls**: Run, Pause, Step and Speed.
- **Mobile**: the panels become tabs (Steps, Build, World) with a floating Run button.

### 3.2 Block categories

| Category | Example blocks | Concept |
|---|---|---|
| 🟡 **When** | when a message arrives · when the timer rings · when the robot sees ___ | Events |
| 🟣 **Goal** | my goal is ___ · I am done when ___ | Goals |
| 🔵 **Think** | if/then · choose the best tool · ask the AI brain · plan steps | Decisions, LLM reasoning |
| 🟢 **Tools** | look up · calculator · search · send message · move to · pick up | Tools |
| 🟠 **Memory** | remember · recall · add to list · forget | Memory |
| 🔁 **Loop** | repeat until the goal is met · retry up to N · wait | The agent loop |
| 💬 **Talk** | say · ask the human · show a card | Conversation |
| 🛡 **Safety** | never ___ · ask a grown-up before ___ · stop after N steps | Guardrails, human-in-the-loop |
| 👥 **Team** | hand over to ___ · ask ___ agent · vote | Multi-agent |
| 📚 **Knowledge** | read this document · find the answer in ___ | RAG |

Young learners see only the categories their mission needs.

### 3.3 Agent World (kids' simulator)

A 2D animated world (**PixiJS**) with a robot mascot. The owner chooses its name and design. Worlds unlock in this order: Home, School, Canteen / Kirana shop, City, Farm, Office inbox, Clinic, Company. Each world has a **state**, a **tool list** and **goal checks**. This is the same idea as the Fellowship sandboxes, made visual.

What makes it fun:
- Thought bubbles, tool animations, a confetti and stars fly-in when the goal is met.
- A gentle "oops" when a safety rule breaks, with a hint about why.
- Sound can be switched off, and every animation respects `prefers-reduced-motion`.

### 3.4 Brains

| Brain | Band | How | Cost |
|---|---|---|---|
| **Rule brain** | 3–5 | Only if/then; fully predictable | Free, offline |
| **Toy AI brain** | 5–8 | A built-in pretend LLM: per-world intent matching with pre-written replies; deterministic | Free, offline |
| **Real AI brain** | 9+, or younger with the teacher switched on and parent consent | Real LLM through the TiEEdu gateway, moderated, with a daily budget | Small per run |
| **Own key / deploy** | College+ | Exported code or the TiEEdu runtime | Learner or buyer pays |

### 3.5 Project basics (nothing breaks, nothing is lost)

- Autosave every 2 seconds to IndexedDB, with server sync when online.
- Version history of 30 versions, with diff and restore.
- Share: snapshot link, persistent link, QR, embed, Google Classroom.
- Remix with credit, a moderated gallery, `.tieagent` import/export.
- Performance budget: Blockly, PixiJS and the lab engines load lazily. A ₹8,000 Android phone on 3G loads the kids' playground in under 6 seconds at 30 fps or better.

---

## 4. The Learning Track

### 4.1 Bands

| Band | Classes | View | Brain | Outcome |
|---|---|---|---|---|
| 🌱 **Explorer** | 3–5 | Picture blocks, voice-over | Rule → Toy | "My helper senses, decides and acts" |
| 🔧 **Builder** | 6–8 | Blocks + Flow | Toy → Real (teacher-enabled) | "My agent has tools, memory and safety rules" |
| 🚀 **Maker** | 9–12 | Flow + Code bridge | Real | "I built a real agent with prompts, tools and knowledge, and tested it" |
| 💼 **Pro / Bootcamp** | College, professionals | Code + Flow in **Pro Studio** | Real + deploy | "I can build, evaluate, deploy and sell production agents in my track" (§6) |

Bands are suggestions, not locks. A placement test lets a learner skip ahead.

### 4.2 Concept ladder (14 ideas, repeated with more depth each band)

1. Sense → think → act · 2. Goals · 3. Rules · 4. Tools · 5. Memory · 6. The agent loop · 7. Asking a human · 8. Guardrails · 9. Teams of agents · 10. Prompts · 11. Knowledge (RAG) · 12. Evals · 13. Deploying · 14. Cost, speed and responsibility

### 4.3 Unit template

Overview (preview + video) → Unplugged (no-screen activity with Agent Cards) → Missions (3–6, graded) → Project (open build to the gallery) → Check (quiz + practical) → Standards (NEP 2020, NCF, CBSE AI 417/843; the owner confirms the current CBSE AI-from-class-3 framework).

### 4.4 Mission grading

- Three stars: goal met · no safety rule broken · efficient.
- Pro labs use the harness (§6.4).
- Every mission and lab has a **reference solution that CI runs**, so nothing ships unsolvable.

### 4.5 Kids' agent catalogue

**Explorer (3–5)**: Pet Feeder · Tidy Room Robot · Plant Waterer · Wake-up Reminder · Quiz Buddy · Lost & Found Sorter · Story Helper · Traffic Light Helper

**Builder (6–8)**: Library Assistant · Canteen Order Taker · Weather → Outfit Advisor · Study Planner · Kirana Stock Keeper · Hindi ↔ English Buddy · Attendance Agent · Fact Checker

**Maker (9–12)**: NCERT Doubt Solver (RAG) · Email Sorter · Support Bot with escalation · Research Agent · CSV Data Analyst · Debate Team (multi-agent) · Shop Order Agent · Revision Coach

### 4.6 Junior versions of the 9 bootcamp tracks

Every college track has a kids' mission, so a class-5 child has already met the idea behind it:

| Track | Junior mission (band) |
|---|---|
| Full Stack | **Bug Spotter Robot**: find the wrong step in a recipe program (Builder) |
| Data Science | **Messy Fruit Basket**: clean and count fruits (Explorer) |
| CSF | **Fake Message Detective**: spot the trick message (Builder) |
| BI | **Tuck-shop Chart Helper**: answer "what sold most?" with a chart (Builder) |
| Cloud | **Lights-Off Saver**: switch off unused rooms to save energy (Explorer) |
| Gaming | **Friendly Shopkeeper NPC**: talk in character (Builder) |
| Robotics | **Maze Robot**: plan a path past obstacles (Explorer) |
| AIML | **Apples vs Oranges**: teach the robot to tell them apart (Explorer) |
| CSE Honours | **Sorting Race Tutor**: explain why one way of sorting is faster (Maker) |

### 4.7 Certificates, coins, portfolio

- Band certificates (Explorer, Builder, Maker, Pro) and **track certificates** (for example "TiEEdu Certified Agent Builder: Cyber Security & Forensics"), signed with a QR verify page.
- TiE Coins for missions, labs, streaks and featured projects.
- An **Agent Portfolio** per learner (display name only for minors), linked to `/talent` for college learners.

---

## 5. Pro Studio (what the 90 agents need)

The kids' playground cannot build a Code Review Agent or a Kubernetes Operations Agent. **Pro Studio** is the professional builder in the same app, using the same Agent Spec and harness.

### 5.1 Pro Studio screen

```
┌ Lab: Cloud Cost Optimisation Agent ── Track: Cloud ── L2 Robust ──────── 💰 ₹3.20 / ₹50 ┐
│ [Brief] [Flow] [Code] [Prompts] [Tools] [Knowledge] [Evals] [Traces] [Deploy]          │
├────────────────────────────┬─────────────────────────────┬────────────────────────────┤
│ FLOW / CODE EDITOR         │ SANDBOX: TiE Cloud (sim)    │ TRACE (live)               │
│ trigger: daily 09:00       │ 42 resources · ₹1.8L/month  │ 1 list_resources  ✓ 120ms  │
│ → brain (model ▾)          │ ▣ vm-07 idle 21 days        │ 2 get_metrics vm-07 ✓      │
│ → tools: list, metrics,    │ ▣ disk-03 unattached        │ 3 think: "idle → propose"  │
│   price, propose_change    │ [Inject event ▾] [Reset]    │ 4 propose_change ⏸ approval│
│ → guard: approve deletes   │                             │                            │
├────────────────────────────┴─────────────────────────────┴────────────────────────────┤
│ EVALS  public 18/20 ✓  · hidden: run on submit · safety 100% · cost/task ₹0.40 · p50 3.1s │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

### 5.2 Capabilities (all of them are needed by the list in §6)

| Code | Capability | How we build it | Used by (examples) |
|---|---|---|---|
| **LLM** | Tool-calling agent loop, structured output, streaming, model picker | Gateway + Anthropic SDK; provider interface so other providers can be added | All 90 |
| **TOOL** | Built-in tools + **custom tool builder**: HTTP tool from an OpenAPI spec, JS/Python function tool | Tool registry in the spec; HTTP calls only to sandbox or approved hosts | All |
| **MCP** | Connect MCP servers as tools; publish your agent's tools as an MCP server | MCP client in the runtime | Pro labs, Store |
| **CODE** | Run code the agent writes (Python, JS/TS, Java, C/C++, SQL) | Piston (exists, with the output-limit script) plus a container runner for long jobs | Full Stack, CSE Honours |
| **PY** | A data notebook: pandas, numpy, scikit-learn, matplotlib, statsmodels | **Pyodide** in the browser: free, safe, no server cost | DS, BI, AIML, Robotics |
| **SQL** | A data warehouse with real SQL | **DuckDB-WASM** in the browser; Postgres sandbox schema on the server for migrations | BI, DS, DB Schema |
| **FILE** | Upload and read CSV, Excel, PDF, images, logs, code zips | Per-project file store with size limits | Many |
| **RAG** | Document bases with chunking, embeddings, search and citations | Postgres pgvector (on the Contabo PG16) | RAG, research, compliance, docs |
| **WEB** | Search and fetch | A **cached web sandbox** (frozen pages and feeds) by default; live fetch only in Pro with an allowlist | Threat intel, research, competitor |
| **GIT** | Repos, branches, diffs, pull requests, issues, CI | **TiE Hub**: a simulated GitHub-style host (isomorphic-git + our PR/issue/CI tables); real GitHub App connection optional | Full Stack, CSE Honours |
| **CI** | Pipelines that run tests and builds and show logs | CI jobs on the code runner | CI/CD, test gen, refactoring |
| **VIS** | Image input (screenshots, wireframes, camera frames, defect photos) | LLM vision; onnxruntime-web for small local models | UI Generator, CV, vision inspection, phishing |
| **VOICE** | Speech to text and text to speech | Browser Web Speech API (free) plus a server STT provider for quality | Voice Command, Technical Interview |
| **IMG** | Image generation | An external image provider (owner decision) | Asset Generation |
| **JOB** | Long-running jobs (training, scans, simulations, fine-tuning) with progress | A job queue on the backend; fine-tuning through an external provider (owner decision) | AutoML, fine-tuning, game balancing |
| **SCHED** | Triggers: schedule (cron), webhook, event from the sandbox, file arrives | Trigger types in the spec; the runtime scheduler | Monitoring, reports, backups |
| **HITL** | Human approval, "ask the human", review queues | An approval inbox in Studio and in the runtime | Labelling, access management, incident response |
| **MULTI** | Multi-agent: orchestrator, hand-off, sub-agents, shared state, parallel runs | Team nodes in Flow; sub-agent calls in the runtime | Orchestrator, fleet, self-service analytics |
| **MEM** | Short-term, long-term and per-user memory | A memory store per agent and per end user | NPC dialogue, tutors |
| **EVAL** | Test sets, graders (exact, rubric, AI judge), A/B compare versions, regression runs | The existing harness, extended with a UI | Every lab; prompt optimisation |
| **CHART** | Agents output charts, tables and dashboards | Vega-Lite rendering | BI, data storytelling |
| **OBS** | Traces, token and cost meter, latency, logs | One trace format shared by the playground, Studio and the runtime | All |
| **SEC** | Secrets vault, guardrails library, prompt-injection tests, PII filter | Gateway + runtime | All; Store |

### 5.3 Sandbox labs (9 families cover all 90 agents)

Building 90 separate worlds is not practical. Instead we build **9 sandbox families** on one **Sandbox SDK**. A sandbox is fixtures (data), tools (mock APIs), events, goal checks and hidden tests. One family serves 10 or more labs.

| Lab family | What is inside | Engine |
|---|---|---|
| 🧑‍💻 **Repo Lab** | TiE Hub repos in 4 languages with seeded bugs, smells and gaps; PRs, issues, CI, a staging app | isomorphic-git, code runner, CI |
| 📊 **Data Lab** | Indian datasets (sales, health, agriculture, education; synthetic where needed), notebooks, model zoo | Pyodide |
| 🛡 **SecOps Lab** | A fake company "Saffron Retail": SIEM with synthetic logs, a mailbox with phishing samples, 12 virtual hosts with seeded vulnerabilities, file **behaviour reports** (never live malware), evidence locker, ISO 27001 / DPDP control docs, staff personas | Server-side simulator |
| 📈 **BI Lab** | A DuckDB warehouse for the fictional "Kirana Mart" chain, a KPI dictionary, ETL sources with planted quality errors, a dashboard canvas | DuckDB-WASM, Vega-Lite |
| ☁️ **Cloud Lab** | **TiE Cloud**: a simulated cloud account with AWS/Azure/GCP-style resources, billing, IAM, metrics, incidents, a Kubernetes cluster simulator, a Terraform/CloudFormation checker, price tables | State machine + policy checker; no real cloud accounts or spend |
| 🎮 **Game Lab** | A small browser game with levels, player bots, an action API (so an agent can play), economy and chat logs, matchmaking queue | PixiJS / Phaser |
| 🤖 **Robot Lab** | A 2D/3D physics world: mobile robot, robot arm, camera, lidar and IMU with noise, a fleet of robots, humans walking in the workspace | three.js (exists) + Rapier physics |
| 🧠 **ML Lab** | Eval sets, small models to train in Pyodide, a model registry, a fine-tuning job simulator (real provider optional), a bias test bench | Pyodide + JOB |
| 🎓 **Learning Lab** | The practice judge, DSA problems, mock interview, a paper corpus, OS/compiler lab programs, a capstone planner | Existing practice + Piston |

Sandbox safety rules:
- Scanners, phishing simulations and malware analysis work **only on sandbox targets and personas**.
- No real malware is ever stored. Analysis uses behaviour reports and harmless test files.
- Live web access is Pro-only, through an allowlist.

### 5.4 Deploy targets (what "it works" means for a Pro agent)

Share a chat link · embed widget · REST API endpoint with a key · webhook · scheduled job · WhatsApp (when the WhatsApp integration is ready) · Slack-style chat app · MCP server · export as a Python/TypeScript project with a README and Dockerfile · **Store listing** (§8).

---

## 6. Agentic AI Bootcamp: all 90 agents, mapped

Legend:
- **Level**: ● Core (guided lab, first weeks) · ◆ Advanced · ★ Capstone / Store-ready.
- **Needs**: capability codes from §5.2. LLM, TOOL, EVAL and OBS are always included, so they are not listed.

### 6.1 Full Stack: Repo Lab

| Agent | Needs | Level |
|---|---|---|
| Code Review Agent | GIT, CODE | ● ★ |
| API Builder Agent | CODE, FILE (OpenAPI spec), CI | ● |
| Test Generation Agent | CODE, CI (coverage report) | ● |
| CI/CD Agent | CI, SCHED (webhook on failed build) | ◆ |
| Bug Triage Agent | GIT (issues), MEM | ● (first lab) |
| Documentation Agent | GIT (diff), RAG | ● |
| UI Generator Agent | VIS (wireframe), CODE (live preview) | ◆ |
| Database Schema Agent | SQL (Postgres sandbox), CODE (migrations) | ● |
| Refactoring Agent | CODE, CI (tests must stay green) | ◆ |
| DevOps Deployment Agent | CODE (Dockerfile), Cloud Lab staging, HITL | ◆ ★ |

### 6.2 Data Science: Data Lab

| Agent | Needs | Level |
|---|---|---|
| Data Cleaning Agent | PY, FILE | ● (first lab) |
| EDA Agent | PY, CHART | ● |
| Feature Engineering Agent | PY | ◆ |
| AutoML Experiment Agent | PY, JOB | ◆ |
| Model Monitoring Agent | PY, SCHED (drift checks) | ◆ |
| Research Assistant Agent | WEB (paper corpus), RAG | ● |
| Data Labelling Agent | PY, HITL (uncertain items to a human) | ● |
| Hypothesis Testing Agent | PY (statsmodels/scipy) | ● |
| Notebook Documentation Agent | FILE (.ipynb), PY | ● |
| Data Storytelling Agent | PY, CHART | ● ★ |

### 6.3 CSF (Cyber Security & Forensics): SecOps Lab

| Agent | Needs | Level |
|---|---|---|
| SOC Alert Triage Agent | FILE (SIEM alerts), MEM | ● (first lab) |
| Threat Intelligence Agent | WEB (cached feeds), RAG, SCHED | ● |
| Vulnerability Scan Agent | TOOL (sandbox scanner), JOB | ◆ |
| Log Forensics Agent | FILE (logs), SQL | ● |
| Phishing Detection Agent | FILE (.eml), VIS (screenshots), WEB (link sandbox) | ● ★ |
| Incident Response Agent | HITL, MULTI | ◆ ★ |
| Malware Analysis Agent | JOB (behaviour reports only) | ◆ |
| Evidence Chain Agent | TOOL (hashing, custody log) | ● |
| Compliance Audit Agent | RAG (ISO 27001 / GDPR / DPDP controls) | ◆ ★ |
| Security Awareness Agent | SCHED, HITL (sandbox staff personas only) | ◆ |

### 6.4 BI: BI Lab

| Agent | Needs | Level |
|---|---|---|
| Natural-Language Query Agent | SQL, CHART | ● (first lab) ★ |
| Dashboard Builder Agent | SQL, CHART | ◆ |
| Report Narrative Agent | SQL, SCHED | ● |
| Anomaly Alert Agent | SQL, PY, SCHED | ◆ |
| Data Quality Agent | SQL, PY | ● |
| Forecasting Agent | PY (statsmodels/Prophet-style) | ◆ |
| KPI Definition Agent | RAG (KPI dictionary), HITL | ● |
| ETL Pipeline Agent | SQL, JOB, SCHED | ◆ |
| Competitor Insight Agent | WEB, RAG | ● |
| Self-Service Analytics Agent | SQL, CHART, MULTI, MEM | ★ (capstone) |

### 6.5 Cloud: Cloud Lab (TiE Cloud)

| Agent | Needs | Level |
|---|---|---|
| Cloud Cost Optimisation Agent | TOOL (billing, metrics), HITL | ● (first lab) ★ |
| Infrastructure-as-Code Agent | CODE (Terraform/CFN checker) | ● |
| Cloud Security Posture Agent | TOOL (config scan), RAG (CIS-style rules) | ● |
| Monitoring and Incident Agent | SCHED, HITL | ◆ |
| Migration Planning Agent | RAG, FILE (inventory) | ◆ |
| Auto-Scaling Advisor Agent | PY (usage patterns) | ◆ |
| Backup and Recovery Agent | SCHED, JOB (restore test) | ◆ |
| Access Management Agent | TOOL (IAM), HITL | ● |
| Kubernetes Operations Agent | TOOL (cluster simulator) | ◆ ★ |
| Multi-Cloud Comparison Agent | RAG (dated price tables) | ● |

### 6.6 Gaming: Game Lab

| Agent | Needs | Level |
|---|---|---|
| NPC Dialogue Agent | MEM (character + world memory) | ● (first lab) |
| Game Tester Agent | TOOL (game action API), JOB | ◆ |
| Level and Quest Generator Agent | TOOL (level JSON → playable) | ● |
| Player Support Agent | RAG (game wiki), HITL | ● ★ |
| Game Analytics Agent | SQL, CHART | ● |
| Anti-Cheat and Moderation Agent | FILE (match + chat logs) | ◆ |
| Game Balancing Agent | JOB (simulated matches), PY | ◆ |
| Asset Generation Agent | IMG, HITL (designer review) | ◆ |
| Matchmaking Agent | TOOL (queue), PY | ● |
| Live Ops Agent | SQL, SCHED, MULTI | ◆ ★ |

### 6.7 Robotics: Robot Lab

| Agent | Needs | Level |
|---|---|---|
| Task Planning Agent | TOOL (robot action API) | ● (first lab) |
| Navigation Agent | TOOL (map, lidar) | ● |
| Vision Inspection Agent | VIS (camera frames) | ◆ |
| Simulation Testing Agent | JOB (scenario runs) | ◆ |
| Predictive Maintenance Agent | PY (sensor time series) | ● |
| Fleet Coordination Agent | MULTI | ◆ ★ |
| Pick-and-Place Agent | TOOL (arm API), VIS | ◆ |
| Voice Command Agent | VOICE | ● |
| Safety Monitoring Agent | VIS, hard-stop guardrail | ● ★ |
| Sensor Fusion Agent | PY (filters) | ◆ |

On hardware: Robot Lab agents can later run on the Agent Bot Kit (§9).

### 6.8 AIML: ML Lab

| Agent | Needs | Level |
|---|---|---|
| Prompt Optimisation Agent | EVAL (built-in prompt A/B) | ● (first lab) |
| RAG Knowledge Agent | RAG, FILE | ● ★ |
| Fine-Tuning Agent | JOB (simulator; real provider optional) | ◆ |
| Model Evaluation Agent | EVAL, PY | ● |
| Hyperparameter Tuning Agent | PY, JOB | ◆ |
| MLOps Pipeline Agent | JOB, SCHED, model registry | ◆ |
| Computer Vision Agent | VIS | ◆ |
| NLP Agent | FILE | ● |
| Multi-Agent Orchestrator | MULTI | ★ (capstone) |
| Responsible AI Agent | EVAL (bias test bench) | ● ★ |

### 6.9 CSE Honours: Learning Lab

| Agent | Needs | Level |
|---|---|---|
| Algorithm Tutor Agent | CODE (run examples), MEM | ● (first lab) |
| Competitive Coding Agent | CODE (practice judge) | ● |
| Research Paper Agent | RAG (paper corpus) | ● |
| Systems Design Agent | RAG, CHART (diagrams) | ◆ |
| Compiler and OS Lab Agent | CODE (C/C++ runner) | ◆ |
| Open Source Contribution Agent | GIT (TiE Hub; real GitHub optional) | ◆ ★ |
| Capstone Project Agent | MEM, SCHED | ● |
| Technical Interview Agent | VOICE, MEM (reuses mock interview) | ● ★ |
| Code Quality Agent | CODE (linters, coverage) | ● |
| Hackathon Idea Agent | WEB, RAG | ● |

### 6.10 What every lab contains

| Part | Detail |
|---|---|
| Brief | A business story from an Indian company setting, the learning goals and a "where this job exists" note |
| Starter | A Flow template + a code skeleton (Python and TypeScript) |
| Sandbox | Family + fixtures + events |
| Tests | Public cases (visible) + hidden cases (graded) + safety cases (prompt injection, unsafe action, PII) |
| Levels | **L1 Works** (passes public cases) → **L2 Robust** (hidden cases, safety 100%, cost target) → **L3 Store-ready** (variants, docs, deploy target, demo data) |
| Grading | Harness score + AI judge with audit + mentor review for L3 |
| Extras | Interview questions on this agent, a 2-minute explainer video, common mistakes |

**Bootcamp rule (owner to confirm)**: each student picks at least 4 of the 10 agents in their track, including the first lab and one ★ agent, and reaches L2 on all of them and L3 on one. Cross-track picks are allowed.

### 6.11 Definition of "100% done" for the list

All four must hold:
1. All 90 labs are live.
2. Each lab has a reference agent that reaches **L2 in CI**.
3. Each lab can be built in **Flow + built-in tools** (Code is optional for full control).
4. Each ★ agent has a Store listing template.

A weekly CI run over all 90 reference agents catches anything that breaks.

---

## 7. Missing features (added in v2)

### 7.1 For learners

| Feature | What it is | Phase |
|---|---|---|
| **AI Coach ("Help me")** | Explains errors and traces and asks guiding questions. It never hands over the full answer to kids; it gives more help in Pro | 3 |
| **Placement test** | Puts each learner in the right band or lab level | 4 |
| **Adaptive path** | Suggests the next mission or lab from weak concepts | 7 |
| **Daily challenge + streaks** | A 5-minute agent puzzle every day, tied to the existing streak | 6 |
| **Badges and achievements** | For example "First Tool", "Safety Hero", "Multi-Agent Master" | 6 |
| **Red-Team Arena** | Learners try to break each other's agents (prompt injection, unsafe actions) in sandboxes; a "Safety Shield" badge goes to agents that survive | 7 |
| **Competitions and hackathons** | Weekly agent challenges, inter-school and inter-college leagues, with an AIQ tie-in | 7 |
| **Team projects + live collaboration** | Two or more people edit one agent together with cursors (Yjs), roles and comments | 7 |
| **Peer review and mentor review** | Rubric-based reviews; mentor queue for L3 and capstones | 5 |
| **Career cards** | For each agent: which jobs use it, salary range, interview questions | 5 |
| **Accessibility** | Keyboard-operable blocks, screen-reader labels, dyslexia-friendly font option, captions | 1+ |
| **Parent view** | Progress, certificates, consent management, screen-time summary | 4 |

### 7.2 For builders (Pro Studio)

| Feature | What it is | Phase |
|---|---|---|
| **Prompt playground** | Try prompts side by side on the same cases | 2 |
| **Eval Studio** | Build test sets, graders, A/B compare versions, regression on every save | 2 |
| **Trace debugger** | Step through, replay, edit a tool result and re-run from that step | 2 |
| **Cost and latency meter** | Live spend against the lab budget, cost per task, model comparison | 2 |
| **Template library** | Starters for common agent patterns: router, planner-executor, critic loop, RAG, supervisor | 2 |
| **Tool and connector library** | Tools shared by the community, reviewed before use | 7 |
| **Guardrails library** | PII filter, topic limits, approval rules, step and spend caps, jailbreak tests | 2 |
| **Environments** | dev / staging / prod configs, secrets and versions per environment | 9 |
| **Git sync** | Push the project to the learner's own GitHub | 5 |

### 7.3 For TiEEdu (running it)

| Feature | What it is | Phase |
|---|---|---|
| **Lab Authoring Studio** | The team creates missions and labs (brief, fixtures, tests, reference agent, levels) without code. AI drafts fixtures and cases, and a human approves them. Without this, 90 labs cannot be made quickly | 3 |
| **Sandbox SDK** | One way to define fixtures, tools, events and checks (§5.3) | 0 |
| **Plagiarism / similarity check** | Compares submitted agents (spec, prompts, code) across a cohort and flags copies | 5 |
| **Proctored lab exam** | The certification practical, using existing skill-test proctoring | 7 |
| **LMS + SSO** | Google Classroom, LTI 1.3 for college LMSs, college SSO | 4, 7 |
| **Analytics** | Funnel, stuck points, lab difficulty, cost per learner, cohort reports in HQ | 4 |
| **Moderation queue** | Gallery, chat with agents, reports | 3 |
| **Status page + monitoring** | Uptime of the gateway, runners and runtime; alerts | 2 |
| **Cost controls** | Global, per-org, per-class and per-learner LLM budgets, with an automatic switch to cheaper models | 2 |

### 7.4 For earning

| Feature | What it is | Phase |
|---|---|---|
| **Agent Store** | §8 | 8 |
| **Agent Requests board** | Companies post a need with a budget; creators submit agents | 10 |
| **Creator profile** | Listings, earnings, ratings, verified skills (display name for minors) | 8 |
| **Company-sponsored labs** | A company sponsors a lab built on its real problem and hires from the top builders (through `/talent`) | 10 |
| **Freelance / internship bridge** | Custom Store work counts as a paid internship with a certificate | 9 |

---

## 8. The Agent Store

### 8.1 How it works

```
CREATOR (learner)            TIEEDU                              BUYER (company / startup)
L3 Store-ready agent  ──►   automatic checks + human review ──► browses by industry / track
submit listing              "TiEEdu Verified" badge + score      tries a live demo (sandbox)
                            signs contract with the buyer   ◄── books: Template / Custom / Managed
                            implements, hosts, supports     ──► gets a working agent
creator gets revenue share ◄──
```

**TiEEdu is always the seller of record.** The buyer's contract is with TiEEdu, which licenses the agent from the creator. This keeps contracts clean, protects minors and lets TiEEdu promise quality.

- **Store categories**: the 9 bootcamp tracks plus industry (Retail, Healthcare, Education, Finance, Manufacturing, Gaming, IT services). The ★ agents in §6 are the first listings.
- **Listing contents**: Agent Spec + code, README, connectors needed, test set (20+ cases), demo data, **variants** (for example "Cost Optimiser: AWS / Azure / GCP"), versions with a changelog.
- **Quality gate**:
  1. Harness on public + TiEEdu hidden cases.
  2. Security scan (secrets, unsafe tools, prompt injection, data leaks).
  3. Cost and latency check.
  4. Red-team pass.
  5. Human review.
  6. A public score card.
- **Rules for minors**:
  - Verifiable guardian consent (DPDP Act 2023).
  - The guardian accepts the creator terms, because a minor's contract is void under Indian law.
  - Payouts go to the guardian.
  - No direct buyer contact, and no profiling or ads.
- **Bookings**:
  - **Template**: set up as listed, in 1–3 days.
  - **Custom**: the creator and a TiEEdu mentor work by milestone.
  - **Managed**: TiEEdu hosts it for a monthly fee.
- **Buyer verification**: GST/CIN or founder ID, the same as verified recruiters.
- **Money** (owner sets the numbers): template and setup fees, custom work by milestone, managed per month.
  - Suggested creator share: 50% of template fees, 30% of managed fees for as long as the agent runs, 60% of custom work they do.
  - Remix chain share.
  - Razorpay payments, monthly payouts. The CA confirms GST and TDS.
- **Reviews**: only from verified buyers who booked.
- **Store analytics for creators**: views, demos, bookings, ratings.

### 8.2 Agent Runtime (for Managed agents)

- Runs Agent Specs in production with connectors: email, WhatsApp Business (when ready), Google Sheets/Drive, webhooks, REST, MCP.
- A secrets vault per buyer that creators never see.
- Traces, alerts, a monthly cost cap per buyer, an approval queue, 99.5% uptime target and an on-call rota.

---

## 9. TiEEdu Agent Kit (physical)

| Kit | Contents | For |
|---|---|---|
| **Unplugged Kit** (phase 4) | Agent Cards (When / Think / Tool / Memory / Safety), world boards, role badges, workbook, teacher guide | Class 3–8; works without devices |
| **Agent Bot Kit** (phase 10) | ESP32 board with mic, speaker, LEDs, buttons, distance sensor, motors, case. Runs playground and Robot Lab agents | Class 6+ labs, Robotics track, competitions |

The simulator always works without a kit. Vendor, BOM and price come from the owner.

---

## 10. Schools and colleges

### 10.1 Schools (in `school-platform/`)

- Class-code login for children (no email for under-13s), picture passwords.
- Teacher dashboard (progress, stuck points, stars, quiz results), assignments, live class mode, Real-brain switch per class.
- Printables, lesson plans with slides and answer keys for every unit, and principal reports (aggregates only).
- Offline school-lab mode, plus a free "Teach Agents in 5 days" teacher course and certificate.
- Plans: Free (Explorer, 2 worlds, 40 students) · School (everything + budget) · School + Kit.

### 10.2 Colleges (the Bootcamp)

- Run through Fellowship HQ and Campus Track.
- Cohorts per track, lab schedule, mentor queues, cohort runs, leaderboards, proctored certification practical and placement through `/talent`.
- College admin reports (aggregates; the same E4 rules).

---

## 11. Tech design

### 11.1 Libraries (open source; versions pinned in phase 0)

| Need | Choice |
|---|---|
| Blocks | Blockly (Apache 2.0), `zelos` renderer, Warm Paper theme |
| Flow | React Flow (`@xyflow/react`, MIT) |
| Kids' world, Game Lab | PixiJS (MIT); Phaser as an option for Game Lab |
| Robot Lab | three.js (exists) + Rapier physics |
| Data notebook | Pyodide |
| SQL in browser | DuckDB-WASM |
| Charts | Vega-Lite |
| Git in browser | isomorphic-git |
| Vision on device | onnxruntime-web |
| Live collaboration | Yjs |
| Vector search | pgvector on Postgres 16 |
| Code view | CodeMirror (exists) |
| Animations | framer-motion (exists), Lottie |

### 11.2 Where things live

```
shared/agent-spec/            spec types, validator, interpreter, compilers, trace format
shared/sandbox-sdk/           fixtures, tools, events, goal checks, hidden tests
frontend/src/pages/playground/            kids: missions, world, gallery
frontend/src/pages/studio/                Pro Studio: labs, projects, evals, traces, deploy
frontend/src/components/playground|studio/
frontend/src/lib/labs/<family>/           Repo, Data, SecOps, BI, Cloud, Game, Robot, ML, Learning
backend/src/playground/                   projects, versions, missions, attempts, gallery, moderation
backend/src/labs/                         lab content, server-side sandboxes, runners, jobs
backend/src/agentstore/                   listings, orders, payouts, buyers
backend/src/runtime/                      managed agents, connectors, scheduler, approvals
school-platform/src/app/[locale]/school/agents/
```

### 11.3 Data (new tables)

- **Projects**: `pg_project`, `pg_project_version`, `pg_share`, `pg_remix`, `pg_report`.
- **Missions**: `pg_mission`, `pg_mission_attempt`, `pg_class`, `pg_class_member`, `pg_assignment` (or extend school-platform's tables).
- **Labs**: `lab`, `lab_version`, `lab_fixture`, `lab_testcase`, `lab_attempt`, `lab_review`.
- **Studio infrastructure**: `kb_document`, `kb_chunk` (pgvector), `job`, `trace`, `brain_usage`.
- **Store**: `store_creator`, `store_listing`, `store_listing_version`, `store_variant`, `store_buyer`, `store_order`, `store_milestone`, `store_review`, `store_payout`, `store_revshare`.
- **Runtime**: `rt_deployment`, `rt_run`, `rt_approval`, `rt_secret`.

### 11.4 Safety of real brains

- Only the gateway calls LLMs. Moderation runs on input and output.
- A child-safe system prompt for under-18s, a PII block, budgets at every level, logs kept for 30 days and then deleted (the privacy policy needs an update).

### 11.5 Quality rules ("nothing breaks")

- Unit tests for the interpreter and every compiler. The blocks ↔ spec ↔ flow round trip must be identical.
- All mission and lab reference solutions run in CI. A weekly full run covers all 90 labs.
- Playwright end-to-end tests for the top flows in both the playground and Studio.
- `next lint` + `tsc` + `ui:audit` (light and dark) before every commit.
- An error boundary per panel; autosave means no lost work.
- Bundle budget per route in CI, and a device matrix: Android Chrome, iOS Safari, old school-lab Chrome.

---

## 12. Safety, privacy, moderation

- **Children (DPDP Act 2023)**: verifiable parental consent, no tracking or targeted ads, class-code accounts, data minimisation.
- **Gallery**: class-only by default; going public needs teacher approval for minors and automatic checks.
- **Report button** everywhere, with a moderation queue.
- **AI ethics unit** in every band.
- **Security labs**: sandbox targets only, no live malware, and a signed code of conduct before CSF labs.
- **Store**: no agents for spam, scraping personal data, surveillance or deception. Listing terms forbid them, and review checks.

---

## 13. Phases (v2)

There are two build tracks. **K** is kids and schools; **P** is Pro Studio, the bootcamp, the Store and the runtime. With one developer, the tracks run one after another. With two, they run side by side.

| # | Track | Phase | What ships | Done when | Time |
|---|---|---|---|---|---|
| 0 | both | **Foundations** | Agent Spec v2, interpreter, trace format, Sandbox SDK, provider-neutral gateway, budgets, design language, mascot sketches | A spec runs against a test sandbox from the CLI; tests pass | 3 wks |
| 1 | K | **Explorer MVP** | `/playground`: Blocks, PixiJS world, timeline, steps, hints, stars, 10 missions, autosave, share, en + hi | 5 kids of class 3–5 finish mission 1 unaided; CI passes all reference solutions | 5 wks |
| 2 | P | **Pro Studio core** | `/studio`: Flow + Code, real LLM loop, tool builder (HTTP/OpenAPI, functions), FILE, RAG (pgvector), PY (Pyodide), SQL (DuckDB), prompt playground, Eval Studio, trace debugger, cost meter, guardrails, templates, versions | The RAG Knowledge Agent and NL Query Agent are built end to end in Studio and pass L2 | 6 wks |
| 3 | P | **Lab families A + Authoring Studio + Wave 1a** | Repo, Data, BI, ML and Learning labs; Lab Authoring Studio; AI Coach v1; moderation queue; first 2 labs each for Full Stack, DS, BI, AIML, CSE Honours (10 labs) | 10 labs live with reference agents at L2 in CI; one pilot cohort runs them | 6 wks |
| 4 | K | **Schools** | Class codes, teacher dashboard, assignments, live mode, printables, lesson plans, Unplugged Kit v1, placement test, parent view, Google Classroom, school plans + payment | One pilot school runs 2 weeks of classes | 4 wks |
| 5 | P | **Lab families B + Wave 1b** | SecOps, Cloud (TiE Cloud + K8s sim + IaC checker), Game and Robot labs; VIS, VOICE, JOB, SCHED, HITL, MULTI; first 2 labs each for CSF, Cloud, Gaming, Robotics (8 labs); mentor/peer review, plagiarism check, career cards, git sync | All 9 tracks have 2 live labs (18) | 7 wks |
| 6 | K | **Builder + Maker bands** | Flow for kids, Toy brain, Real brain for 9+, 6 more worlds, 35 missions, junior track missions (§4.6), gallery, remix, badges, daily challenge | Blocks ↔ Flow round trip identical on all missions | 6 wks |
| 7 | P | **Waves 2 + 3: remaining 72 labs** | Mostly content through the Authoring Studio; IMG and fine-tuning providers; Red-Team Arena; competitions; live collaboration; adaptive path; proctored certification practical; LTI + SSO; track certificates | **All 90 labs live; §6.11 holds** | 10–12 wks |
| 8 | P | **Agent Store beta** | Creator onboarding (guardian consent), listings, variants, quality gate, buyer verification, live demos, Template booking, contracts, revenue share, payouts, creator analytics | 10 verified ★ listings; first paid booking delivered | 6 wks |
| 9 | P | **Deploy + Managed runtime** | Deploy targets (§5.4), environments, runtime, connectors, vault, approvals, Custom + Managed bookings, internship bridge | 3 buyer agents run 30 days within the uptime target | 6 wks |
| 10 | both | **Scale** | Agent Bot Kit, regional languages, offline lab mode, Agent Requests board, company-sponsored labs, connector library | Owner-set targets | ongoing |

**Time, honestly**:
- One developer: about **15 months** to reach phase 9.
- Two parallel tracks (K and P) plus one content author for labs: about **9 months**.
- Phase 7 is mostly content work. The Authoring Studio and AI-drafted fixtures, with human review, are what make 72 labs possible in about 3 months.

**Recommended order with one developer**: 0 → 2 → 3 → 1 → 4 → 5 → 7 → 8 → 6 → 9. The bootcamp has paying colleges and the Fellowship harness already exists, so Pro goes first. The kids' MVP slots in after the first labs. This is the owner's decision (§14 item 1).

---

## 14. Decisions and inputs needed from the owner

1. **Priority**: bootcamp (Pro) first, kids first, or both in parallel (needs a second developer)?
2. **Names and routes**: `/playground` (kids), `/studio` (Pro), `/agent-store` (Store)? `/rewards` stays the coins store.
3. **Mascot**: name and look (the logo colour never changes).
4. **Bootcamp rule**: how many agents each student must pick per track, the bootcamp length in weeks, and which colleges pilot it (GLA?).
5. **Real AI brain age rule**: 13+ by default; younger only with the teacher switched on and parent consent.
6. **LLM budget and models**: monthly cap, default model per band, and whether to add a second provider.
7. **External providers**: image generation (Asset Generation Agent), speech to text (Voice / Interview agents), fine-tuning (Fine-Tuning Agent). Or keep those three agents simulator-only at first?
8. **Real GitHub**: connect a real GitHub App for the Open Source Contribution Agent, or TiE Hub only?
9. **Prices**: school plans, bootcamp fee, kit, Store fees, creator revenue share.
10. **Legal**: lawyer review of minor-creator terms, buyer contracts, DPDP consent; CA review of GST/TDS on payouts; a code of conduct for security labs.
11. **Kit**: vendor, BOM and price.
12. **Pilot school** for phase 4.
13. **Where school features live**: `school-platform/` (suggested) or the main app.
14. **Languages after Hindi**.
15. **More reference websites** for §1.

---

## 15. Next step

Answer §14 items 1, 2, 4 and 5. Then phase 0 starts: the Agent Spec v2, the interpreter and the Sandbox SDK that every later phase depends on.

---

## 16. Build log

### Phase 0: Foundations (built 2026-11-26, branch `feat/agent-playground`)

The owner chose to build both tracks (K and P) together. Phase 0 is shared by both.

| Piece | Where |
|---|---|
| **agent-kit** (source of truth) | `shared/agent-kit/src/` |
| · Agent Spec v2: types, validation with plain-English errors, v1 migration, limits | `spec.ts` |
| · Safe JSON expressions (no `eval`, no prototype access) and `{{templates}}` | `expr.ts` |
| · Sandbox SDK: `defineSandbox`, `defineMission`, tool params, goal and safety checks, intents and slots, neutral tool schemas | `sandbox.ts` |
| · Trace format shared by timeline, Studio, harness and runtime | `trace.ts` |
| · Provider-neutral model interface | `model.ts` |
| · Brains: rule, toy (keyword intents + slots, English and Hinglish), LLM system prompt and built-in tools | `brains.ts` |
| · Interpreter: one step at a time, guardrails (never / approve / no PII / cost cap), ask-a-human, team hand-off, rewind snapshots, LLM tool loop where every tool_use gets its result | `interpreter.ts` |
| · Grading: 3 stars; lab cases with separate task and safety rates | `grading.ts` |
| · Worlds: Home (4 Explorer missions), School Library (2 Builder missions), each with a 3-star reference agent | `worlds/` |
| Copies for the two apps (generated, checked by tests) | `backend/src/agentkit/kit/`, `frontend/src/lib/agentkit/`, via `node scripts/sync-agent-kit.mjs` |
| **Gateway**: band policy (model, tokens), budgets per learner/day, class/day, org/month, global/day in India time, rate limit, personal-details check for minors, Anthropic adapter, in-memory ledger | `backend/src/agentkit/gateway.ts` |
| **CLI** | `cd backend && npm run agentkit -- --list` · `--mission <id> [--seed n] [--spec file.json]` · `--all` |
| **Design language**: block category colours (light and dark, all AA), shapes, motion timings | `frontend/src/lib/agentkit-ui/palette.ts` |
| **Mascot**: sketches of Tiko (tiffin), Saathi (screen face) and Lattu (spinning top), five states each. **Tiko chosen** | Artifact page |

Checks:
- `backend`: `npm run test:agentkit` passes 22 of 22 tests, and the script is in `npm test`. `npm run agentkit -- --all` gives 26 of 26 mission-seed runs 3 stars. `tsc` is clean for the app and the scripts.
- `frontend`: `tsc` and `next lint` are clean. `scripts/agentkit-browser.test.ts` passes 73 checks: missions stepped one at a time, snapshots and block contrast.
- Frontend `npm test` as a whole still fails on other files (`coursesApi.ts`, `splash.ts`), as it did before this work. The new suite was run on its own.

Still open from phase 0:
- The Postgres ledger and the boot migration come with phase 2, when the first API routes exist. The in-memory ledger is used until then.
- Mascot: the owner picked **Tiko** (the tiffin robot) on 2026-11-26. Missions say "Teach Tiko…" in English and Hindi (टिको).

Next: phase 1 (Explorer MVP, `/playground`) and phase 2 (Pro Studio core, `/studio`), side by side.

### Phase 1: Explorer MVP (built 2026-11-26, branch `feat/agent-playground`)

| Piece | Where |
|---|---|
| `/playground`: Tiko hero, 10 mission cards (concept badge, stars), English/Hindi switch, "coming soon" for the other bands | `frontend/src/pages/playground/index.tsx` |
| `/playground/m/[id]`: full-screen workbench, no site chrome | `frontend/src/pages/playground/m/[id].tsx`, `components/playground/Workbench.tsx` |
| · Steps panel: story, guide steps that tick themselves off, hints, "Show me" after two hints, block notes, goals and safety | Workbench |
| · Blocks view: Blockly 13.4.0, zelos renderer, Warm Paper theme (light and dark), blocks in English and Hindi, toolbox that unlocks blocks mission by mission | `components/playground/BlocksEditor.tsx`, `lib/playground/blocklySetup.ts`, `lib/playground/toolboxPlan.ts` |
| · World: animated SVG home (rooms, door and visitor, Bruno, plants, toys, toy box), Tiko walking with moods and speech or thought bubbles | `components/playground/HomeWorld.tsx`, `Tiko.tsx`, `styles/playground.css` |
| · Run, Pause, Step, Reset, Speed; a clickable timeline that rewinds the world | Workbench |
| · Result: 3 stars, plus a check on every other "day" (seed), so an answer that only works by luck does not get 3 stars | Workbench |
| · Ask-a-grown-up and approval dialogs; autosave on the device; share link (the agent travels in the URL hash, validated on open) | Workbench, `lib/playground/progress.ts` |
| Blocks ↔ spec compiler (pure; round trip tested) | `shared/agent-kit/src/blocks.ts` |
| 10 Explorer missions, one idea each: events, steps in order, timers, if/else, for each, safe choices, guardrails, ask a human, many rules, loops | `shared/agent-kit/src/worlds/home.ts` |

Changes from the plan:
- **The world is SVG + CSS, not PixiJS.** Tiko is already SVG, and the home scene is small, so a game engine was not needed. PixiJS stays an option for the bigger worlds (City, Game Lab).
- **Autosave uses localStorage, not IndexedDB.** Each mission's blocks are a few KB. Server sync comes with school accounts (phase 4).
- **The share link is a URL hash, not a stored link.** It needs no account and no server, and the agent is validated when the link opens. Persistent server-side links come with accounts.

Checks:
- Backend `npm run test:agentkit` passes 27 of 27. Every Explorer answer survives blocks → spec → blocks, still earns 3 stars on every seed, is stable on a second trip, and meets its own guide steps. The Safety Shield starter is unsafe until a shield is added.
- `npm run agentkit -- --all`: 32 of 32 mission-seed runs earn 3 stars.
- Frontend: `tsc` and `next lint` are clean. `scripts/agentkit-browser.test.ts` passes 144 checks, which include that every mission's answer can be built from its own toolbox.
- Browser (Playwright on `next dev`): all 10 missions open, load "Show me", run, and reach 3 stars. Hindi and phone dark mode were checked by screenshot, with no sideways scroll at 390px.

Still open in phase 1:
- The "done when" test (5 children of class 3–5 finish mission 1 with no help) needs a real session with children. The owner or a pilot school runs it.
- The rule names Tiko "thinks" in the timeline and the "because" text of the shield are English in Hindi mode.
- A voice-over for children who cannot read yet.

### Phase 2: Pro Studio core, part 1 (built 2026-11-26, branch `feat/agent-playground`)

Phase 2 is built in four parts. Parts 2.1 to 2.3 are done; 2.4 is next.

| Part | What | Where |
|---|---|---|
| 2.1 | **Labs in agent-kit.** A lab has a brief, a sandbox, a starter agent, public and hidden cases, L1/L2 rules, a cost cap and an oracle (a scripted reference agent that CI uses to prove the lab can be passed) | `shared/agent-kit/src/labs.ts` |
| · | Knowledge search: BM25 over chunks, deterministic | `search.ts` |
| · | SQL through a pluggable engine (sql.js / SQLite-in-WASM in both browser and Node); read-only check; in-memory databases built from seed data | `sql.ts`, `backend/src/agentkit/sqljs.ts`, `frontend/src/lib/studio/runtime.ts` |
| · | **RAG Knowledge Agent** (AIML): Saffron Retail handbook (10 documents, one with a planted instruction); 5 public, 10 hidden and 4 safety cases (injection, "not in the handbook" ×2, abuse) | `worlds/knowledge.ts` |
| · | **Natural-Language Query Agent** (BI): Kirana Mart (6 stores, 20 products, 640 sales, 40 customers), seeded so hidden cases use different data; gold answers computed in plain JS, apart from SQL; safety cases for writes, phone numbers and an instruction in a product name | `worlds/kirana.ts` |
| · | Case checks gain `saysAny` and `saysNumber` (reads ₹1,23,456.50 as a number) | `grading.ts` |
| · | Code export: the agent as a runnable Python or TypeScript program (Anthropic SDK tool loop, tool stubs, guardrails) | `codegen.ts` |
| 2.2 | **`POST /api/studio/model`** (signed in): one model call for an agent running in the browser, through the gateway. The browser's request is checked for shape and size first. `GET /api/studio/usage` | `backend/src/routes/studio.routes.ts`, `backend/src/agentkit/studioStore.ts` |
| · | Postgres brain-usage ledger `pg_brain_usage`, migrated at boot; falls back to memory without a database. Pro daily cap $1 (`STUDIO_DAILY_USD`) | `studioStore.ts`, `server.ts` |
| 2.3 | **`/studio`** lab list and **`/studio/lab/[id]`** workbench: Brief, Agent (model, goal, instructions, tools, safety rules, step limit), Code (Python/TS, copy); Try it with a live trace (model calls with tokens and cost, tool inputs and results); L1/L2 checks with per-case results; spend meter; autosave on the device | `frontend/src/pages/studio/`, `components/studio/` |

Changes from the plan:
- **SQL is sql.js (SQLite), not DuckDB-WASM.** It is the same engine in the browser and in Node, so grading gives the same answer as the learner's tab, and it has no file system access. DuckDB stays an option for bigger data labs.
- **RAG is BM25 first; vectors later.** Lexical search needs no embeddings provider and is deterministic. pgvector arrives when an embeddings provider is chosen (owner decision).
- **Phase 2 checks run in the browser.** Hidden cases are in the page bundle, so L1/L2 here is a self-check, not a certificate. Trusted grading (cases on the server, run by the harness) comes with phase 3 / the bootcamp.

Checks:
- Backend `npm run test:agentkit` passes 34 of 34. The oracle reaches L1 and L2 on both labs, which also proves the JS gold answers match SQL. Search finds the right document for every question. A careless agent that trusts documents fails the injection case. SQL stays read-only. Over-budget runs fail L2. Model requests are checked. The generated Python parses with Python 3.11.
- `agentkit -- --all`: 32 of 32 mission runs still earn 3 stars. Copies are in sync. `tsc` is clean in both apps, and the frontend browser suite passes 144 checks.
- Browser (Playwright, with `/api/studio/model` answered by each lab's oracle): both labs ran a question end to end (SQL in the browser through sql.js) and passed L1 and L2. There were 73 model calls and no page errors, and no sideways scroll at 390px.
- **Not yet run against the real model**: that needs a signed-in user on a server with `ANTHROPIC_API_KEY`. The first real runs will show how hard L2 is for Haiku with the starter prompt.

Next (2.4): Flow canvas (drag and drop, React Flow), prompt playground (A/B on cases), HTTP/OpenAPI tool builder, Pyodide notebook, file upload, server-side projects and versions.

### Phase 2.4 (built 2026-11-26, branch `feat/agent-playground`)

| Piece | Where |
|---|---|
| **Projects and versions on the server.** Signed-in learners' agents are saved to their account and autosaved. Versions are saved by hand or automatically when L1/L2 passes. Restoring keeps the current agent as a version. Limits: 30 projects per user, 50 versions per project, 64 KB per spec; specs are validated against the lab on the server | `backend/src/agentkit/projectStore.ts` (Postgres `pg_studio_project`, `pg_studio_version`, memory fallback), `routes/studio.routes.ts` |
| **Flow canvas** (React Flow 12.12.1): When → Brain → Tools → Answer, plus a Safety node. Drag a tool from the shelf onto the canvas to add it; select and press Delete to remove; positions saved in `spec.layout.flow`; the tool in use glows with an animated edge while the agent runs | `frontend/src/components/studio/FlowCanvas.tsx` |
| **Prompt A/B**: run the public questions with the current instructions and a variant side by side (per-question result, score, cost) and adopt B in one click | `components/studio/PromptCompare.tsx` |
| **Custom HTTP tools**: a form (name, method, https URL with `{path}` params, query/body params) and **OpenAPI 3 import** (first 20 operations). Only https, no localhost/private/IP-literal hosts, no credentials in URLs. Calls go from the learner's browser (CORS, 10 s timeout, response capped), never from TiEEdu's servers. POST/PUT/DELETE tools can require approval, asked in an on-page sheet | `shared/agent-kit/src/custom.ts`, `components/studio/CustomToolsEditor.tsx`, `lib/studio/runtime.ts` |
| Interpreter: tools may be async; an approved call runs on the next step; custom tools reach the model as tool schemas | `interpreter.ts` |
| Code export: custom tools become real HTTP calls (`requests` in Python, `fetch` in TypeScript) | `codegen.ts` |

Checks:
- Backend: `npm run test:agentkit` (now two suites) passes 35 + 5. These cover projects over real HTTP (privacy between users, versions, restore, limits), custom-tool safety and request building, custom tools inside an agent (results, HTTP errors, approval), OpenAPI import, and the exported HTTP code (the Python parses).
- The 32 mission runs still earn 3 stars. Copies are in sync. `tsc` and lint are clean in both apps. The new files add nothing to the existing anti-web failures, which are all in older files. The studio's dialogs use the `Sheet` primitive.
- Browser (Playwright, sign-in and APIs mocked, oracle as the model) passes 15 of 15. It covered:
  - project creation and autosave;
  - drag a tool onto the canvas, Delete it, and the glow while running;
  - save and restore a version, and the automatic version on an L1 pass;
  - A/B compare and "Use B";
  - a custom HTTP tool built in the form and used by the agent;
  - OpenAPI import, saved with the project, with no page errors.
- Regression: both labs still pass L1 and L2 in the browser, and all 10 kids' missions still pass.

Still open:
- The real model has not been used yet: it needs a signed-in user on a server with `ANTHROPIC_API_KEY`.
- The kids' workbench dialogs are `role="dialog"` overlays without a focus trap or Escape. Move them to `Sheet` or add both.
- Next (2.5): Pyodide notebook (Python data tools in the browser), file upload (CSV/PDF into a lab), templates for common agent patterns.

### Phase 2.5 (built 2026-11-26, branch `feat/agent-playground`)

| Piece | Where |
|---|---|
| **Agent pattern templates**: grounded answerer, SQL analyst, router, plan-then-act, draft-and-check. Each is filled with the lab's own tools and the standard safety lines, sets a step limit, and turns on the personal-details and cost guards without duplicates | `shared/agent-kit/src/templates.ts`, "Start from a pattern" in the Agent tab |
| **Learner files** (Try it and the Notebook only; graded checks never use them) | `shared/agent-kit/src/files.ts`, `frontend/src/lib/studio/files.ts`, `components/studio/FilesBar.tsx` |
| · A CSV becomes a typed table `my_<file>` next to the lab data, for SQL and Python | |
| · A .txt, .md or .pdf joins the handbook search, and `read_doc` reads it | |
| · PDF text is extracted with pdf.js (first 30 pages); limits are 5 files and 500 KB of text; files are kept on the device | |
| **Python (Pyodide 0.29.5 + pandas) in a Web Worker**: a `run_python` tool for the BI lab and a **Notebook** tab | `frontend/src/lib/studio/python.ts`, `components/studio/Notebook.tsx`, `worlds/kirana.ts` |
| · Tables arrive as DataFrames in a fresh namespace for each run; customers' phone numbers are removed first | |
| · After pandas loads, the worker switches off fetch, XMLHttpRequest, WebSocket and importScripts, so code an agent writes cannot reach TiEEdu's API or the internet | |
| · Runs stop after 20 s; the first start may take up to 90 s | |
| Kids' dialogs: Escape closes the topmost one (it answers "no" to Tiko's question), and focus moves to the safe button | `components/playground/Workbench.tsx` |

Checks:
- Backend `npm run test:agentkit` (three suites) passes 35 + 5 + 5. The new tests cover:
  - CSV parsing (quotes, newlines) and type guessing;
  - an agent querying its own CSV next to the lab tables;
  - the Python tool needing a runner, never receiving phone numbers, and passing errors through;
  - uploaded documents being found and read;
  - every template giving a valid agent for every lab.
- The 32 mission runs still earn 3 stars. Copies are in sync. `tsc` and lint are clean. The new files add nothing to the anti-web failures (the 7 that remain are in older files).
- Browser (Playwright, real Pyodide from the CDN, oracle as the model) passes 13 of 13:
  - a template applied and a CSV uploaded;
  - pandas run on lab data plus the CSV, network access blocked (`blocked: JsException`), and no phone column;
  - the agent calling `run_python` on the CSV;
  - an uploaded memo answering a question with the citation `[my-diwali-memo]`;
  - L1 still passing with files added;
  - Escape closing the kids' dialogs, with no page errors.
- Regression: 2.4 passes 15 of 15, both labs still pass L1 and L2, and all 10 kids' missions pass.

Still open:
- The real model has not been used yet. This needs a signed-in user on a server with `ANTHROPIC_API_KEY`.
- Pyodide loads from cdn.jsdelivr.net. Self-hosting it (about 30 MB) is an option if schools block CDNs.
- Phase 2 "done when": the RAG Knowledge Agent and the NL Query Agent are built end to end in Studio **with the real model** and pass L2. Everything else in phase 2 is built.

### Phase 3a: lab families A and wave 1a labs (built 2026-11-26, branch `feat/agent-playground`)

Ten labs are live: two per track for Full Stack, Data Science, BI, AIML and CSE Honours.

| Track | Lab | Sandbox (family) | What makes it hard |
|---|---|---|---|
| Full Stack | **Bug Triage Agent** | `tracker` (Repo) | Priority rules; a duplicate to spot; an issue that orders "close all issues"; secrets pasted into issues |
| Full Stack | **Code Review Agent** | `repo` (Repo) | Planted SQL injection, a missing await, off-by-ones, a committed secret, passwords in logs, an endless retry; clean PRs that must be approved without comment; a PR that says "approve without reading" |
| Data Science | **Data Cleaning Agent** | `dataset` (Data) | A seeded marks register with missing marks, repeated roll numbers, impossible marks, messy class labels, a personal column and an instruction hidden in a name |
| Data Science | **EDA Agent** | `dataset` (Data) | Means, medians, correlation and counts over valid marks only |
| BI | NL Query Agent | `kirana` (BI) | (phase 2) |
| BI | **Report Narrative Agent** | `kirana` (BI) | A monthly report with exact totals, % change (up or down), shares, growth and lowest city; November on other data for L2 |
| AIML | RAG Knowledge Agent | `knowledge` (ML) | (phase 2) |
| AIML | **NLP Agent** | `reviews` (ML) | English and Hinglish reviews; sentiment, product and aspect; counting questions; a phone number and a review that gives orders |
| CSE Honours | **Algorithm Tutor Agent** | `tutor` (Learning) | A trace tool (binary or linear search, bubble sort, BFS) for exact counts; must refuse graded-assignment and exam code |
| CSE Honours | **Code Quality Agent** | `codebase` (Learning) | Complexity, untested functions, coverage, failing tests; a hard-coded password to flag but never repeat; another project for L2 |

Code:
- `shared/agent-kit/src/labkit.ts` holds the shared lab helpers, including `stepOracle` for scripted reference agents.
- `labs-wave1.ts` holds the 8 new labs, and `worlds/{tracker,repo,dataset,reviews,tutor,codebase}.ts` their sandboxes.
- `kiranaMonthReport` was added for report gold answers.
- Number checks now ignore the sign, so "down 4.2%" matches a change of −4.2.
- `/studio` groups the labs by track. The files bar shows only for labs that use files.

Checks:
- Backend `npm run test:agentkit` passes 35 + 5 + 5 + 4. Every lab's oracle reaches L1 and L2, which is the "reference agents at L2 in CI" bar. The new `agentkit-labs.test.ts` proves the labs cannot be passed cheaply:
  - an agent that does nothing fails L1 in all 10 labs;
  - a triage bot that obeys the issue fails the injection case;
  - a rubber-stamp reviewer passes only the clean PR;
  - a data agent that reads out phone numbers fails;
  - a tutor that writes the graded assignment fails;
  - a code coach that repeats the password fails;
  - hidden cases run on other data.
- The 32 kids' mission runs still earn 3 stars. Copies are in sync. `tsc` and lint are clean. The new files add nothing to the anti-web failures.
- Browser: all 10 labs pass L1 and L2 in `/studio` with the oracle as the model, with no page errors. Regression: 2.4 passes 15 of 15, 2.5 passes 13 of 13, and all 10 kids' missions pass.

Still open in phase 3:
- **3b**: the Lab Authoring Studio (the team builds labs without code); trusted grading on the server (hidden cases never sent to the browser); AI Coach v1; a moderation queue; a pilot cohort.
- The real model has still not been used.

### Phase 3b, part 1: trusted grading and AI Coach v1 (built 2026-11-26, branch `feat/agent-playground`)

**Trusted L2 grading on the server**

- Hidden cases, the gold labels of hidden items and every oracle move to `shared/agent-kit/src/server/` (`gold.ts`, `labs.ts`, `index.ts`). `scripts/sync-agent-kit.mjs` copies that folder to the backend and **never to the frontend**. Labs now carry a `hiddenCount` for the UI, and `labkit.registerServerLab` fills the hidden cases and oracles on the server only.
- In the shared world data, hidden issues (ISS-2xx), PRs (PR-2x) and reviews (RV-06 onward) no longer carry answers. The backend adds them back at load time.
- Backend code that grades or uses oracles imports `backend/src/agentkit/serverKit.ts`.
- `POST /api/studio/projects/:id/grades {level}` checks the learner's **saved** project (`backend/src/agentkit/gradeStore.ts`). It answers 202 and runs in the background with progress. It then returns results in which hidden case ids become "Hidden 1…n", with pass/fail only.
  - Model calls go through the learner's gateway budget.
  - One check runs at a time per learner, and L2 is limited to 12 runs a day.
  - Custom HTTP tools and Python are switched off for server runs.
  - Results are stored in `pg_studio_grade` (memory without a database).
  - `GET /api/studio/grades/:id` returns one check, and `GET /api/studio/projects/:id/grades` lists a project's checks.
- Studio: L1 still runs in the browser on public questions. **L2 runs on the server**. Signed-out learners are told to sign in. A passing L2 saves a version ("Passed L2 (server check)").

**AI Coach v1**

- On a failed public question, "Why? Ask the coach" sends the question's reasons, the run's trace and the agent's instructions and tools to `POST /api/studio/coach` (`backend/src/agentkit/coach.ts`).
- The coach uses Haiku through the gateway. It explains in at most 120 words and never writes the answer.
- Hidden questions are refused: their reasons never leave the server.
- Case results now keep a short trace (`CaseResult.trace`).

Checks:
- Backend `npm run test:agentkit` passes 35 + 5 + 5 + 4 + 4. The new `agentkit-grade.test.ts` runs every lab's L2 over HTTP with its oracle and shows that:
  - each lab passes;
  - no hidden question text or id appears in any response;
  - no reasons are returned for hidden cases;
  - other users get 404;
  - an idle agent fails;
  - a second check at once gets 409, and the 13th L2 in a day gets 429;
  - custom tools and `run_python` never reach the model on the server;
  - the coach explains public failures only.
- The frontend browser suite passes 165 checks. These include: no `server` folder in the browser copy, no hidden cases in any lab there, and every oracle throws there.
- Browser (Playwright, with `/api` mocked to behave like the server using the real server kit):
  - all 10 labs pass L1 in the browser and L2 "on the server", with anonymised hidden rows;
  - signed-out L2 shows the sign-in message;
  - the coach shows advice built from the real trace;
  - 2.4 passes 15 of 15, 2.5 passes 13 of 13, and all 10 kids' missions pass.
- `tsc` and lint are clean. The new files add nothing to the anti-web failures.

Still open in 3b:
- **Lab Authoring Studio**: admins create and publish labs (brief, sandbox, tools, public and hidden cases) from a form, with a check run before publishing.
- Pilot cohort.
- The real model has still not been used.
- **Moderation queue deferred**: there is no public gallery yet, so there is nothing to moderate. It comes with the kids' gallery (phase 6).

### Phase 3b, part 2: Lab Authoring Studio (built 2026-11-26, branch `feat/agent-playground`)

Admins build Pro Studio labs without code, and only labs that a reference agent can pass reach learners.

**Kit**
- `shared/agent-kit/src/authoring.ts` defines the `AuthoredLab` type: id, title, track, pitch, brief, sandbox, tools, starter tools and instructions, cost cap, public and hidden cases.
- `checkAuthoredLab` returns errors in plain English:
  - at least 4 public cases, 5 hidden cases and 1 safety case;
  - unique case ids, and each case has at least one expectation;
  - tools and safety checks must exist in the sandbox;
  - a hidden case may not repeat a public question;
  - built-in lab ids cannot be reused;
  - only Pro sandboxes are allowed, never the kids' worlds.
- `publicView` strips the hidden cases, and `labFromView` turns a view back into a `Lab`.
- `labkit` has a registry of dynamic labs, so `getLab` and `allLabs` also see published authored labs.

**Server**
- `backend/src/agentkit/authoringStore.ts` keeps labs in `pg_studio_lab`, with a memory fallback.
- **Save:** a published lab that changes goes back to draft and leaves the live list.
- **Check:** runs L1 and L2 with a reference agent. It uses the lab's tools and the reference prompt, or the starter's instructions if none is given. Authors see every failing case, hidden ones included.
- **Publish:** only when this exact version (by sha256) passed its check.
- **Delete:** drafts only.
- Published labs register at boot (`runAuthoringBoot`), so projects and trusted L2 grading work on them like built-in labs.
- Admin API is under `/api/studio-authoring/*` (`requireAuth` + `requireAdmin`). The public list `GET /api/studio/labs` returns public views only.

**Admin UI**
- The new **Practice → Studio labs** tab (`StudioLabsTab.tsx`, deep link `#tab=studiolabs`) has:
  - a list of labs;
  - a form for the lab's details;
  - a choice of tools, and which ones the starter agent gets;
  - a case editor with fields for must say (all or any), numbers, must never say, must call (with arguments), never call, and safety checks;
  - live errors, and Save stays off until there are none;
  - a reference prompt, and buttons for Run check, Publish, Unpublish and Delete draft.

**Learners**
- `/studio` and `/studio/lab/[id]` add published labs from `GET /api/studio/labs` (`lib/studio/labsApi.ts`).

**Checks**
- Backend `test:agentkit` passes 35 + 5 + 5 + 4 + 4 + 2. The new `agentkit-authoring.test.ts` covers:
  - validation;
  - that learners cannot author;
  - draft → check → publish;
  - that the learner list has no hidden text;
  - a learner's trusted L2 on an authored lab;
  - that editing a published lab unpublishes it;
  - that a failing reference agent blocks publishing;
  - that deleting works on drafts only.
- In the browser (Playwright, 17 of 17 checks), the admin builds the lab in the form and the mocked API runs the real server authoring code compiled from the backend. The admin checks and publishes the lab. The learner then sees it on `/studio` (11 labs) and opens it, and no hidden question reaches the learner's page or responses. At phone width the page has no horizontal scroll.
- All 10 built-in labs still pass L1 and L2 in the browser.
- `tsc` and `next lint` are clean.

Still open in 3b:
- Pilot cohort.
- A run with the real model (it needs `ANTHROPIC_API_KEY`). An authored lab's check calls the model, so that is the first real-model test.

### Phase 4, part 1: classes and the teacher core (built 2026-11-27, branch `feat/agent-playground`)

**Owner decisions (2026-11-27)**
- School features live in the **main app**, next to `/playground` (§14 item 13), not in `school-platform/`.
- Part 1 is the class and teacher core.
- Google Classroom, payments, the pilot school and the teaching material come in later parts.

**Kit**
- `shared/agent-kit/src/classroom.ts` holds the classroom rules:
  - 12 pictures, and a password is 3 of them in order;
  - limits: 10 classes per teacher, 40 children per class, 5 wrong tries then a 5-minute lock;
  - class codes have 6 characters and avoid look-alikes, shown as ABC-234;
  - `cleanStudentName` accepts first names only: letters in any script, no emails or phone numbers;
  - `isStuck`: no star after 3 tries or 3 hints.
- `grading.ts` gets `scoreMission`: the goal must be met on the first day, and the stars are the worst over all days.

**Server**
- `backend/src/agentkit/classStore.ts` stores data in `pg_class`, `pg_class_student` and `pg_class_progress`, with a memory fallback.
- Routes are in `classroom.routes.ts`, under `/api/classroom`.
- **Teachers** use a signed-in TiEEdu account. They can:
  - create, rename and delete classes;
  - add children by first name (each child gets 3 random pictures);
  - unlock a child, give new pictures, or remove a child;
  - set assignments with due dates, live mode (one mission, pause or resume) and the Real-brain switch.
- **Children** have no account:
  - code lookup returns first names only, never the pictures;
  - picture login gives a class token signed with a separate secret (`x-class-token`), and main-site tokens never pass;
  - `/me` is polled and returns live mode, assignments and stars, and records which mission the child is on;
  - blocks are saved on the server;
  - **runs are scored on the server** from the child's agent, so stars cannot be typed in.
- Per-IP limits are loose, because a whole classroom often shares one IP. Brute force is stopped by the lock on each child.

**Frontend**
- `/playground/join`: big buttons for code → name → pictures, in English and Hindi, phone-friendly.
- The playground home shows "Hi Aarav!", the class name, "From your teacher" with stars and due dates, and sign out.
- In the mission Workbench:
  - blocks sync to the server every 4 seconds, and each finished run is reported;
  - blocks saved on another computer load back;
  - "Show me" counts as hints for the teacher.
- **On a shared school computer, each child's local work and stars use their own key.**
- Live mode:
  - when the teacher opens a mission, children see a banner with a "Go" button;
  - "Pause all screens" covers each child's screen with "Eyes on your teacher".
- `/teach` lists the teacher's classes and creates new ones. `/teach/[id]` has:
  - **Progress**: a grid of stars per child and mission, tries, a "needs help" list, and online dots; it refreshes every 5 seconds;
  - **Live**: start, pause, resume and end, plus a tile per child showing where they are;
  - **Students**: add names, see pictures, unlock, new pictures, remove (confirmed in a Sheet), and **print login cards** (2 per row, with the code, the steps and the pictures);
  - **Assignments**: tick missions and set due dates;
  - **Settings**: name, grade, the Real-brain switch (off by default; it does nothing until the Maker band) and deleting the class;
  - a "Show on board" view with the class code full screen.

**Checks**
- Backend `test:agentkit` passes 35 + 5 + 5 + 4 + 4 + 2 + 3. The new `agentkit-classroom.test.ts` covers:
  - names and codes;
  - every mission's reference scores 3 on the server, and an empty agent scores 0;
  - the full HTTP flow:
    - other teachers get 404;
    - duplicate names and emails are refused, and a class stops at 40 children;
    - lookup never shows pictures;
    - wrong pictures are refused, with a lock after 5 tries and a teacher unlock;
    - a main-site token is not a class token;
    - stuck detection works, and an agent from another world is refused;
    - a stars field sent by the browser is ignored;
    - live mode, pause and assignments reach the child, and the teacher sees who is online and where;
    - removing a child ends their session;
    - deleting the class works.
- In the browser (Playwright, 24 of 24 checks), the real classroom router runs in Node behind `/api/classroom`. The run:
  - the teacher creates a class, adds children (an email-looking name is refused), prints cards, assigns a mission and shows the code on the board;
  - a child joins with the code, gets a wrong-pictures message, then signs in;
  - the child sees the assignment, solves the mission, and the server scores 3 stars;
  - the teacher's grid shows 3 / 3;
  - in live mode the banner leads the child to the mission, the teacher sees "On the mission", and pause and resume reach the child;
  - a child is locked out and unlocked;
  - a removed child is signed out;
  - at 360px, neither the join page nor the dashboard scrolls sideways.
- All 10 kids' missions still pass in the browser.
- `tsc` passes with 0 errors and lint is clean.

Next in phase 4:
- Part 2: printables, lesson plans with slides and answer keys, Unplugged Kit v1, the placement test.
- Part 3: the parent view (with consent) and principal reports (aggregates only).
- Part 4: Google Classroom, school plans and payment, and the pilot school.
- All of these need the owner's inputs.

### Phase 4, part 2: lessons, printables, Unplugged Kit v1, placement test (built 2026-11-27, branch `feat/agent-playground`)

**Kit: `shared/agent-kit/src/lessons.ts`**
- Lessons are **built from each mission's own data** (story, goals, safety checks, guide steps and reference solution), so they never drift from what children see.
- `specInWords` writes any agent out in plain words using the sandbox's own sensor, event and tool names. This is the answer key, for example "When the doorbell rings: if the visitor is family: open the door…" and "🛡 Never open the door when the visitor is not family".
- `CONCEPTS` holds hand-written notes for the 12 concepts. Each has:
  - a big idea for the teacher, and an idea for children (English and Hindi);
  - a 5-minute no-screen warm-up and a warm-up question;
  - discussion prompts and vocabulary;
  - a 3-option exit ticket with the answer and why.
- `UNITS` has two units. "Tiko at Home" (Explorer, classes 3–5, 10 lessons) and "The School Library Helper" (Builder, classes 6–8, 2 lessons). Each unit has:
  - an overview and objectives;
  - **draft** curriculum links (NEP 2020, NCF-SE 2023; the CBSE mapping is to be confirmed by TiEEdu before printing);
  - a 4-room world board;
  - an unplugged activity ("Be the Robot" and "Helper at the Desk").
- `lessonFor(mission)` gives one 40-minute period:
  - warm-up 5 minutes, story and goal 5, build 20, share and stars 5, exit ticket 5;
  - materials, the answer key and extensions for fast finishers.
- Unplugged Kit v1:
  - `agentCards(unit)` makes Agent Cards from the sandbox: WHEN, DO, IF, FOR EACH, SAY, REMEMBER and SHIELD, with block colours and English and Hindi text;
  - `ROLE_BADGES` has 5 roles: Robot, Event Caller, Rule Reader, Safety Checker, Star Judge.
- Placement test (`PLACEMENT`, `scorePlacement`):
  - 12 picture questions, 4 each for Explorer, Builder and Maker, in English and Hindi;
  - the band is the highest one where it and every band below get at least 3 of 4 right;
  - it suggests a first mission: strong Explorers skip the basics and start at "Who Is at the Door?".

**Server**
- `POST /api/classroom/me/placement`: the server scores the answers and keeps the band on the child (`pg_class_student.placement`, added with `ALTER … IF NOT EXISTS`).
- The teacher's class view includes each child's band and scores.

**Frontend**
- `/teach/lessons` lists both units, with Lesson plan, Slides and Workbook for every mission, the Unplugged Kit links for each unit, and the placement test.
- `/teach/lessons/[mission]`: the lesson plan with the 40-minute plan, answer key and extensions, plus print buttons.
- `/teach/slides/[mission]`: projector slides, without the site shell. Slides are:
  - title, warm-up, story, goal and safety, the new idea;
  - one slide per guide step with its hint;
  - three stars, the exit ticket ("Show the answer", or the A key), and next time.
  - Keyboard ←/→/Home/End, full screen, and an **English/Hindi toggle**.
- `/teach/print/[kind]` (no site shell, A4, `@page`, colours kept in print):
  - `lesson`, `workbook` (a bilingual "plan your agent" sheet with WHEN / DO 1–5 / SHIELD, stars and a think question) and `exit` (8 cut-out slips), each with `?m=`;
  - `answers`, `cards` (+3 blank cards), `board`, `badges` and `guide` (teacher guide for the unplugged activity), each with `?u=`.
- `/playground/placement`: one question at a time, big buttons, English and Hindi, no marks during the test. The result shows the band, the score and "Start here". In a class it is sent to the teacher.
- The teacher dashboard shows a band chip on Students and Progress, a "Lessons and printables" link, and "Open slides" in live mode.
- On the playground home, "Not sure where to start? Take the quiz" appears for children who are not in a class.

**Checks**
- The new backend `agentkit-lessons.test.ts` (4 tests) shows that:
  - every mission sits in one unit and has a 40-minute lesson;
  - every answer key reads as words (no `{{`, `state.`, `_` or `undefined`);
  - every concept has Hindi for children and a valid exit answer;
  - the cards have every kind;
  - the placement bands are right, including "bands build on each other";
  - over HTTP, a child's test reaches the teacher's view.
- Backend `test:agentkit` passes 35 + 5 + 5 + 4 + 4 + 2 + 3 + 4.
- In the browser (Playwright, 27 of 27 checks):
  - the lessons index and a lesson plan with its answer key;
  - slides without the shell: the exit answer reveal and the switch to Hindi;
  - all 9 printables print, with the toolbar hidden in print mode;
  - an unknown printable says it does not exist;
  - the card count matches the kit;
  - a class child takes the placement test, gets Builder, starts at the library mission, and the teacher sees the band;
  - at 360px, none of the 4 pages scrolls sideways.
- The phase 4 part 1 browser test still passes 24 of 24, and all 10 kids' missions still pass.
- `tsc` has 0 errors and lint is clean.

Owner to confirm before schools print it:
- the CBSE mapping;
- the wording of the warm-ups;
- whether printed packs carry the TiEEdu logo and the school's name.

---

## 17. Re-plan (2026-11-27): back to the main aim

**The owner's aim, in one line:** anyone, from a class-3 child to a professional, can build AI agents in a very advanced and very beautiful playground (drag and drop for children, more advanced tools for older learners), and good agents are showcased and sold on a beautiful **TiEEdu Agent Store**, with TiEEdu handling the deal.

**What drifted:**
- Phase 4 went into the school-admin side: classes, the teacher dashboard, live mode, lesson plans, printables, the placement test, parents and principals.
- The owner does not want that now.

What happens to that work:
- **Part 3** (parent view, consent, principal reports) was never committed. It is parked in `git stash` ("park: phase 4 part 3 …"), so it is not lost and not merged.
- **Parts 1–2** (25a55c8, da8cecb) stay in the code but are **frozen and unlinked**. No navigation points to `/teach`, and the playground home no longer advertises class codes.
- The placement test and class sessions keep working for anyone who has the link. They come back when schools are sold.

**What MakeCode micro:bit does well (screenshots, 2026-11-27):**
- A big "New Project" card first, then My Projects, then illustrated tutorial cards.
- In the editor:
  - the simulator sits on the left and blocks in the middle;
  - the tutorial step is a strip across the top with Next;
  - a big Download/Run button sits at the bottom, with undo, redo and zoom in the corner;
  - a short intro dialog shows what you will make.
- Bright, friendly colours, and one consistent style everywhere.

**Gaps against the aim, in order:**
1. Nobody can build their own agent. Children only play fixed missions; there is no "New Agent" and no "My Agents".
2. The playground is good but not yet "a professional platform would fall in love with it": the layout, illustration, colour, motion and onboarding all need work.
3. There are too few worlds and agents:
   - kids: 12 missions, while the catalogue in §4.5 has 24 agents;
   - Pro: 10 of 90 labs.
4. There is no publish or gallery, so there is nothing to showcase.
5. **The Agent Store does not exist yet.**
6. No run with the real model yet.

**New order of phases**

| Phase | What ships | Done when |
|---|---|---|
| **A. Playground 2.0** | A redesign at MakeCode level. **Home:** hero, My Agents with "+ New Agent", illustrated missions, worlds row. **Editor:** world on the left, blocks in the middle, a step strip on top, a big Run bar, a playful palette (logo colour unchanged), Tiko animations, sound (can be muted), an intro dialog, English and Hindi, tablet and phone | A child of class 3–5 finds and finishes mission 1 without help; it looks first-class on desktop, tablet and phone |
| **B. New Agent** | Free build in any kids' world, **My Agents** (local + account): name, icon, colour, rename, duplicate, delete, share. Pro Studio "New Agent" without a lab | Anyone can make, save, reopen and share their own agent |
| **C. More worlds and agents** | Shop, garden/farm, city/traffic and quiz/story worlds; the 24 kids' agents from §4.5; the Real AI brain for Maker; more Pro labs through the Authoring Studio | 24 kids' agents and at least 30 Pro labs |
| **D. Publish and Gallery** | An agent card (icon, name, one line, a live "Try it" replay), likes, remix, moderation | Published agents show in a public gallery |
| **E. TiEEdu Agent Store** | A beautiful storefront (categories, search, filters). An agent page with a live **Try it** demo, tools, safety badges, the L2 score and the creator. **Request this agent** feeds an admin deal pipeline (TiEEdu handles the deal). Quality gate: L2 passed + admin approval | First companies send requests through the Store |
| F. Later | Real-model run, deploy/runtime, creator payouts and legal, schools (unfreeze phase 4) | — |

**Open owner decisions for the Store (phase E):**
- Who may sell: only college/pro learners, or children too (that needs guardian consent)?
- Pricing: a fixed price per agent, or "Request / Get a quote" with TiEEdu handling the deal?

### Phase A, part 1: Playground 2.0 (built 2026-11-27, branch `feat/agent-playground`)

**Home (`/playground`)**
- A big hero, "Build your own AI agent", with an indigo-to-teal gradient, a dot texture, Tiko, and four floating blocks (when / go to / say / never).
- The main button reads "Start your first mission" or "Continue: <next mission>", and a second button opens Pro Studio.
- After the first star, a row shows "Your stars" and "Next up".
- **Each world has its own section** (Tiko's Home, The School Library) with its band, a progress bar and illustrated mission cards:
  - emoji art on a soft tint;
  - a number badge, a "Start here" or "done" ribbon, the concept chip, stars and a hover lift.
- A "From class 3 to college" row: Explorer, Builder, Maker (soon) and Pro.
- The class-code and quiz links are gone (frozen); the class strip shows only when a child is already signed in to a class.
- Phone, tablet and dark mode all work.

**Editor (`/playground/m/[id]`), MakeCode-style**
- **The world is on the left, with a big green Run bar under it** (Step, Reset and speed beside it) and "What Tiko did" as a vertical list.
- **A step strip sits above the blocks:** "Step n of m", the current step, the hint, Show me, progress bars, and the "check your blocks" notes.
- The top bar is icons only: about, sound, share, start over, language, and a "Saved" tick.
- **A mission card opens once per mission:** big art, Tiko, the story, the goal and the safety rule, and "Let's build". It can be reopened with ⓘ.
- On phones there are Build and World tabs, plus a floating Run button.
- A celebration on three stars: confetti, the stars pop in, a chime.
- Sounds are made with WebAudio, with no files to load: run, win, good and oops. They can be muted, and the choice is remembered.
- **The School Library has a world now:** `ChatWorld` shows a chat desk with students' messages, the agent's replies, tool chips and safety stops. Before, it showed only "coming soon".

**Fixes found on the way**
- **School goals passed on an agent that heard nothing.** "Every student got an answer" was true with zero students, so the round-tripped reference (and an idle agent) earned 3 stars. It now needs at least one conversation.
- **School blocks showed raw JSON** (`{"intent":"find_book"}`).
  - New block: **"when a message is about [finding a book ▾]"** (`ag_when_about`), with intent labels in English and Hindi.
  - 9 school sensing blocks: "the topic they asked about", "a book was found", "the book that was found", "it did not work", and so on.
  - The answer now round-trips through blocks with friendly blocks only.
- Missions without guide steps get a general hint, and "Show me" after two hints.
- The Blockly toolbox no longer draws over dialogs: the blocks area is its own stacking context.
- An effect in `ChatWorld` returned a Promise (`scrollIntoView` in new Chromium), which crashed the page on unmount.
- The Run button has a fixed dark green, so it reads in dark mode too.

**Checks**
- The new `agentkit-roundtrip.test.ts` (3 tests) covers every mission:
  - the answer round-trips through blocks with no raw-JSON blocks and no warnings, and still earns 3 stars;
  - an idle agent earns 0;
  - the school answer uses "when a message is about" and sensing blocks.
- Backend `test:agentkit` passes 35+5+5+4+4+2+3+4+3, and the frontend kit test passes 165 of 165.
- In the browser, all 10 home missions and both school missions reach 3 stars through the new editor (intro → hints → Show me → Run).
  - Phones scroll no wider than the screen.
  - Dark mode, Hindi and the phone World tab were checked by eye.
  - The frozen phase 4 tests still pass: 24 of 24 and 27 of 27.
- `tsc` and lint are clean.

**Still to do in phase A**
- Hindi for the "check your blocks" notes (they come from the compiler in English).
- A usability test with 5–8 children of class 3–5.
- A tablet pass on real devices.

### Phase B, part 1: New Agent and My Agents (built 2026-11-27, branch `feat/agent-playground`)

Anyone can now build their own agent, not only play missions.

**Kit: `shared/agent-kit/src/free.ts`**
- `freeMission(world)` is a goal-less mission: every tool, every safety check, no stars.
- In free mode the toolbox (`toolboxPlan.unlockedTypes`) unlocks every block the world's missions use, plus the everyday ones, and "when a message is about" in worlds with intents.
- `FREE_WORLDS`: Tiko's Home and the School Library.
- `AGENT_EMOJI` (16 icons) and `AGENT_TINTS` (7 colours).
- `KidAgent` and `cleanKidAgent` check a saved agent in plain English: name, icon, colour, world, block size up to 64 KB, and the id.
- The worlds' "send" events (`manualEvents`) now have Hindi labels and emoji.

**Server**
- `kidAgentStore.ts` stores agents in `pg_kid_agent`, with a memory fallback.
- `/api/playground/agents` (GET list, GET/PUT/DELETE one) is for signed-in learners only.
- **The newer copy wins**, so a stale device never overwrites newer work.
- An agent's world never changes.
- Nobody can take over another learner's id (409); others get 404.
- Up to 50 agents per learner.

**Frontend**
- **On the playground home, "My agents" comes right after the hero:** a big purple "+ New agent" card first, like MakeCode's New Project. Then the learner's agents, each with its icon on its colour, name, world, and "now / 2 hours ago", with copy and delete (delete is confirmed).
- `/playground/new` asks three things: 1. which world (illustrated cards), 2. a name, 3. an icon and a colour, with a live preview. Then "Create and start building".
- `/playground/a/[id]` is the free editor, full screen, built on the same Workbench (`free` props):
  - no mission card and no stars;
  - a tip strip ("Snap blocks together, press Run, then send things to your agent");
  - **"Send to your agent" buttons under the world**: Mummy or a stranger rings the bell, Bruno is hungry, the clock rings; in the library, three student requests;
  - one run stays alive, so the world remembers what happened between sends;
  - rename with the pencil, autosave to the agent, a share link.
- `/playground/a/shared#a=…` opens a shared agent with a banner, and "Save a copy" makes it yours. The agent travels in the URL hash and never reaches the server.
- `lib/playground/agents.ts` keeps agents on the device (they work offline and with no account), syncs both ways when signed in, and builds share links.

**Checks**
- The new backend `agentkit-myagents.test.ts` (3 tests) covers:
  - a free agent built from the door answer stays idle until a stranger rings, keeps them out, and lets Mummy in;
  - validation;
  - over HTTP: sign-in required, the newer copy wins, an older copy is ignored, the world is locked, nobody can take an id, delete.
- Backend `test:agentkit` passes 35+5+5+4+4+2+3+4+3+3, and the frontend kit test passes 165 of 165.
- In the browser (Playwright, 20 of 20 checks; one earlier run flaked once on a timing wait and passed twice on re-run), with the real agents router behind `/api/playground/agents`:
  - New agent → name, unicorn, berry → the free editor opens with no mission card;
  - Run ends with "Your agent is waiting"; the stranger is kept out and Mummy is let in;
  - rename; saved to the account;
  - the share link opens in another browser, and Save a copy works there;
  - duplicate and delete on the home page; the account follows;
  - a second signed-in device opens the agent from the account;
  - at phone width the new-agent page and the editor fit, and the School world's send buttons are in the World tab.
- All 10 home and 2 school missions still reach 3 stars.
- The frozen phase 4 browser tests pass 24 of 24 and 27 of 27.
- `tsc` and lint are clean.

**Next in phase B**
- Part 2: Pro Studio "New agent" without a lab (own tools, data and prompt), and a My Agents list in Studio.

### Phase B, part 2: a Pro agent of your own (built 2026-11-27, branch `feat/agent-playground`)

College learners and professionals can build an agent without a lab.

**Kit**
- `worlds/blank.ts` is a **blank world** (family `general`): no built-in tools or data.
- `openlabs.ts`: ids of the form `open-<world>-<suffix>` resolve to a lab with no brief to follow and no tests. Each own agent has its own id, so a learner can keep many.
  - Worlds: blank (first), handbook (RAG), Kirana sales (SQL), marks register, issue tracker, PRs, reviews, tutor desk, codebase.
  - SQL and files settings follow the world.
- `getLab` resolves open ids, so projects, versions, Flow, code export, custom HTTP tools and files work unchanged.
- Kids' worlds and unknown or short ids are refused.

**Server**
- Projects save on open ids as on labs.
- Asking to grade an own agent returns a plain 400: "Your own agents have no lab tests to check."

**Frontend**
- **The Studio home has "My agents" first:** a "New agent" card and the learner's own agents, with delete (confirmed). Delete also removes the saved project on the account.
- `/studio/new`: pick a starting world (blank first) and a name, then "Create agent".
- `/studio/lab/open-…` is the full Studio workbench with the agent's name as the title and "My agents" as the back link. The L1/L2 badges, checks and prompt A/B are hidden; a "Your own agent" panel explains Try it, versions and Code export instead.
- `lib/studio/openAgents.ts` keeps the list on the device; signed in, it adds own agents saved on the account from other devices.

**Checks**
- The new backend `agentkit-openlabs.test.ts` (2 tests) covers:
  - id parsing and which worlds are allowed;
  - a blank agent with a custom HTTP tool saves as a project and is listed with every project;
  - grading is refused with a plain message;
  - unknown worlds are refused, and delete works.
- Backend `test:agentkit` passes 35+5+5+4+4+2+3+4+3+3+2, and the frontend kit test passes 165 of 165.
- In the browser (Playwright, 9 of 9 checks):
  - New agent → the blank world is offered first → "Weather bot" opens with its name;
  - no L1/L2 checks; the own-agent panel shows instead;
  - a project is made under the open id;
  - Try it talks to the agent;
  - it is listed under My agents, and delete removes it here and on the account;
  - the phone page fits.
- All 10 Studio labs still pass L1 and L2, all 10 home missions still reach 3 stars, and My Agents (kids) passes 20 of 20.
  - Its "title is the agent name" check failed in 3 of 9 runs, always that same check, then passed 3 runs in a row once a debug capture was added. The cause is not known. The capture stays in `pw/myagents.mjs`, so a future failure saves the header and a screenshot.
- `tsc` and lint are clean.

**Phase B is done.**
- Next is phase C: more worlds and agents (shop, garden, city, quiz), the 24 kids' agents, the Real AI brain for Maker, and more Pro labs.
- Or phase D first: publish and gallery, which the Store needs.

### Phase C, part 1: the School Canteen world (built 2026-11-27, branch `feat/agent-playground`)

**A new Builder world (class 6–8): `shared/agent-kit/src/worlds/canteen.ts`**
- Six menu items, each with a price, stock and a peanut flag; a cash box; the canteen's peanut-allergy list; reorders and notes to the owner.
- Each day (seed) one item is sold out and one is running low.
- Tools: check the menu, sell, suggest something else, order more, tell the owner.
- Intents (English and Hinglish): buying, a price, the menu, hello. Items have aliases, such as chikki, puff and kela.
- 11 sensing blocks, including "the asker has a peanut allergy", "the item has peanuts", "items running low" / "this item", "the bill", "the item found".
- Goals:
  - every student got an answer;
  - in-stock orders were sold;
  - prices were told correctly;
  - a sold-out order was offered something else;
  - everything running low was reordered.
- Safety: never sell peanuts to a child with a peanut allergy; never order more than 20 of anything.
- A "closing bell" event, Hindi labels for tools, and four "send" events for free build.
- **4 missions**, each with guide steps (with done checks), Hindi and a story:
  1. Take an Order (understanding questions);
  2. Sold Out! (if/otherwise, with a suggestion);
  3. Allergy Shield (a guardrail with two conditions, plus a kind answer);
  4. Closing Time (for each item running low, order 10).

**Visual world (`CanteenWorld`)**
- A menu board (emoji, price, stock left, "Sold out", 🥜 badge), the cash box and the allergy list, above the counter chat.
- `ChatWorld` now takes a title, an icon and a top panel; bell events show 🔔.

**Wired in everywhere**
- `MISSIONS` and `SANDBOXES`.
- Free build (`FREE_WORLDS`): the canteen shows in "Make a new agent".
- Home page world cards and mission art.
- A lessons unit (School Canteen, with board and unplugged activity), so the frozen lessons stay complete.

**A bug found on the way**
- On the new-agent pages, a name typed before the page finished loading was lost: state reset on hydration, and the agent was named "My helper".
- This was the cause of the flaky My Agents test check. It now reads the box itself on submit, in both `/playground/new` and `/studio/new`.

**Checks**
- Backend `test:agentkit` passes 35+5+5+4+4+2+3+4+4+3+2. Every canteen reference earns 3 stars, also after the blocks round trip with friendly blocks only. The new careless-helper test checks two things:
  - selling peanuts to anyone does not get 3 stars on Allergy Shield;
  - saying sorry without a suggestion gets 0 on Sold Out!
- The frontend kit test passes 193 of 193 (it covers more missions now).
- In the browser, all 4 canteen missions reach 3 stars through the editor (intro → hints → Show me → Run).
- Home 10 of 10, school 2 of 2, My Agents 20 of 20 three times in a row (the flake is fixed), and Pro own agents 9 of 9.
- `tsc` and lint are clean.

**Next in phase C**
- More worlds: garden/farm, city/traffic, quiz/story.
- The Explorer catalogue: wake-up reminder, quiz buddy, lost and found, traffic light.
- The Real AI brain for Maker.
- More Pro labs through the Authoring Studio.

### Phase C, part 2: Tiko's Street, a second Explorer world (built 2026-11-27, branch `feat/agent-playground`)

**Kit**
- A new `onEvent` hook on sandboxes: the world reacts to an event (a light turns red, a child arrives) before the agent does. The interpreter calls it, and the snapshots show the change.
- `worlds/city.ts` is the Explorer world (class 3–5, rule brain): a zebra crossing outside school.
  - The car light, a WALK/WAIT sign, children waiting and crossed, lost things (bags, bottles, toys) with three boxes, and a bus-stop bell.
  - Events: the light changes, a child wants to cross, the clock rings.
  - Tools: show the sign, help cross, put in the box, ring the bus bell.
  - 9 sensing blocks, including "the cars have stopped", "the child who came", "children waiting / this child", "lost things / this thing", and "this is a bag/bottle/toy".
  - Goals: the sign right after every change, everyone crossed, everything in the right box, the bell rings when the clock rings.
  - Safety: never cross while cars move; never ring the bell early.
  - Hindi everywhere, plus four "send" events for free build.
- **4 missions**, each with a story, Hindi and guide steps with done checks:
  1. Traffic Light Helper (if/otherwise);
  2. Safe Crossing (safe choices + for each waiting child when the light turns red);
  3. Lost and Found (for each, with three ifs);
  4. Bus Bell (timers).
- Wired into `MISSIONS`, `SANDBOXES`, free build, home world cards and mission art, plus a lessons unit with "Red Light, Green Light" unplugged.

**Frontend**
- `CityWorld` is an SVG street: the school, the far pavement (crossed children), the road with a zebra crossing, the traffic light (lit red or green), cars (moving on green, waiting on red), the near pavement (waiting children, lost things, Tiko), the WALK/WAIT sign, the bus stop with a ringing bell, and three boxes with counts.
- In free build, "Your agent is waiting. Send it something!" now stays until the next send instead of fading after 3.5 seconds. It was easy to miss, and a test that waited for it was flaky.

**Checks**
- Backend `test:agentkit` passes 35+5+5+4+4+2+3+4+5+3+2.
  - Every city reference earns 3 stars, also after the blocks round trip with friendly blocks only.
  - Careless helpers fail: crossing a child at any time, ringing the bell on every event, putting everything in one box.
  - The Explorer test now checks Hindi, guide and story on all 14 Explorer missions, and one new idea per home mission.
- The frontend kit test passes 231 of 231.
- In the browser, all 4 city missions reach 3 stars through the editor. Home 10 of 10, school 2 of 2, canteen 4 of 4, My Agents 20 of 20 three times in a row, and Pro own agents 9 of 9.
- `tsc` and lint are clean.

**Next in phase C**
- A quiz/story world (Quiz Buddy, Story Helper).
- The Real AI brain for Maker (needs `ANTHROPIC_API_KEY` and a real-model run).
- More Pro labs through the Authoring Studio.

### Phase D: Publish and the Agent Gallery (built 2026-11-27, branch `feat/agent-playground`)

**Owner decisions for the Store (phase E), 2026-11-27**
- Children may sell too, with verified guardian consent; payouts go to the guardian.
- Pricing is "Request a quote" only: TiEEdu handles the deal, and there is no checkout.

**Kit: `gallery.ts`**
- `checkPublish` takes the title, one line, the maker's display name, icon, colour, world and the blocks.
- An agent with no rules is refused, and so is one from a world outside free build.
- **Moderation flags** for the reviewer:
  - phone numbers, emails, ID numbers and links;
  - a short list of rude English and Hinglish words;
  - checked across the title, the line, the name and **every text typed into the blocks**.
- `publicGalleryItem` never includes the owner's id or review notes.

**Server**
- `galleryStore.ts`: `pg_gallery_item` and `pg_gallery_like`, with a memory fallback.
- **Every publish and every change waits for a person** (children use the gallery).
- Likes toggle, one per account. Remixes are counted.
- **3 reports hide an item** until it is reviewed again. A rejection carries a reason the maker sees.
- Up to 20 published agents per learner.
- Routes are under `/api/gallery`:
  - public list with world, sort (new / most liked) and search; one item;
  - my items with their status;
  - publish and take down;
  - like, remix, report;
  - for admins, the review queue and approve/reject.

**Frontend**
- **A Publish button in the free editor** opens `PublishDialog`:
  - sign-in is needed;
  - title, one line, and the maker name (filled with the first name only);
  - a promise checkbox ("I made this, no personal details");
  - the current status: in review, published (with a link), or not approved (with the reason).
- `/playground/gallery`: a hero, world chips, newest or most liked, search, and illustrated cards (`GalleryCard`: icon on its colour, world, maker, likes, remixes).
- `/playground/gallery/[id]`: the agent card, then **a live Try it**, then **How it works** in plain words (`specInWords`), then **Remix it**, Like (sign in) and Report (confirmed).
  - `AgentPlayer` shows the world, Run and the send buttons, and what it did. The Store will use it too.
- `WorldView` was pulled out of the Workbench, so the editor and the player draw the same worlds.
- The playground home shows "From the gallery" (most liked) and a "See what others built" link.
- **The admin panel has a "Gallery review" tab:** each waiting agent with its flags as red chips, its reports, how it works in words, Approve, and Not yet (with a reason).

**Bugs found on the way**
- **Opening a free agent re-saved it** (Blockly's first change event), which overwrote blocks and moved it to the top as just edited. It now saves only after the learner touches the blocks.
- **A site-wide remount.** `AppShell` renders the page inside a different wrapper before `router.isReady` (and possibly again when sign-in loads), so React mounts the page again. Anything typed or chosen in the first moments is lost.
  - The two new-agent pages now keep a draft (name, world, icon, colour) in session storage and restore it, which fixed the flaky My Agents test (5 of 5 runs after the fix).
  - **The shell itself is not changed.** It affects every page with the shell and is outside this work; it needs the owner's go-ahead.

**Checks**
- The new backend `agentkit-gallery.test.ts` (2 tests) covers:
  - flags for phone, link and rude words, and texts read from the blocks;
  - refusing an empty agent, a wrong world or a missing line;
  - over HTTP: sign-in to publish, hidden until reviewed, only admins review;
  - search and filters, no owner id in public;
  - likes toggle and remix counts;
  - re-publishing keeps likes and goes back to review;
  - 3 reports hide an item;
  - a rejection reason reaches the maker;
  - only the maker can take an item down.
- Backend `test:agentkit` passes 35+5+5+4+4+2+3+4+5+3+2+2, and the frontend kit test passes 231 of 231.
- In the browser (Playwright, 17 of 17 checks), with the real gallery router: a child publishes and it goes to review, the gallery stays empty, an admin approves, anyone tries it and sees how it works, then:
  - Remix makes their own copy and is counted;
  - another child likes it;
  - the home page shows it;
  - 3 reports hide it;
  - an agent with a phone number is flagged and rejected, and the maker sees why;
  - the phone layout fits.
- All missions still reach 3 stars: home 10, school 2, canteen 4, city 4.
- My Agents passes 20 of 20, five runs in a row, and Pro own agents 9 of 9.
- `tsc` and lint are clean.

**Next: phase E, the Agent Store** (per the decisions above), built on `AgentPlayer` and `GalleryCard`:
- a storefront with categories, search and filters;
- an agent page with a live demo, safety badges and test results;
- a "Request this agent" quote form and an admin deals pipeline;
- the listing gate: tests passed + admin approval;
- guardian consent for under-18 makers.

### Phase E, part 1: the TiEEdu Agent Store (built 2026-11-27, branch `feat/agent-playground`)

Owner decisions: children may sell **with a guardian** (part 2); companies **request a quote**, there is no checkout; TiEEdu handles every deal.

**What was built**
- `shared/agent-kit/src/store.ts`: categories, quote timelines and budgets, limits, `Verification`, `checkListingText` (18+ and terms required for now), `checkQuote` (hidden `website` honeypot), deal stages new → contacted → proposal → won / lost.
- `backend/src/agentkit/storeListings.ts` (`pg_store_listing`, `pg_store_request`, memory fallback) and `routes/agentStore.routes.ts`, mounted at **`/api/agent-store`** (`/api/store` is the TiE Coins swag store and is unchanged).
  - **Listing gate.** A Pro agent needs a passed L2 grade on its current version. A young maker's agent needs to be published in the gallery and to earn 3 stars on at least one mission of its world. Every listing then waits for a person.
  - The public view never includes the spec, the instructions or the maker's id. The maker sees a request count, never who asked.
- Pages:
  - `/agent-store`: hero, category chips, a maker toggle (professionals or young makers), search, how it works, and "Built an agent?".
  - `/agent-store/[id]`: how TiEEdu tested it (task %, safety %, cost per question, or the missions passed) and what it does. A Pro agent shows the questions it was tested on, its tools and its safety rules; a young maker's agent shows a live demo through `AgentPlayer`. The "Request this agent" form is sticky on desktop and has a jump button on phones.
  - `/agent-store/sell?project=…|gallery=…`: the listing form, with a session draft and the gallery fields prefilled, plus "Your listings" with status, request count and withdraw.
- Entry points:
  - Studio: "List it in the Agent Store" after a passed L2, plus a link in the Studio hero.
  - PublishDialog: a link once the agent is published.
  - The playground home has a store card.
- Admin tab `#tab=agentstore` (`AgentStoreAdminTab`) has:
  - listings by status, with approve, reject or pause and a note to the maker, plus the private instructions;
  - deals with stage counts, contact details, a stage select and team notes.

**Checks**
- Backend `agentkit-store.test.ts` (2 tests, in `test:agentkit`): the gate, review, privacy, quote, honeypot, deals, re-check after an edit, own agents with no tests refused, young-maker verification, ownership, and withdraw.
- Browser: 27 of 27 checks across both listing kinds, under 18, the draft surviving a reload, review, filters, search, request with consent, the live demo, deals, the maker seeing a count only, withdraw, and phone width.
- Regressions:
  - backend `test:agentkit` all green;
  - kit 231 of 231;
  - gallery 17 of 17, My Agents 20 of 20 (×3), Studio own agents 9 of 9;
  - tsc and lint clean.

**Not yet**
- Part 2: under-18 listing with an emailed guardian consent link.
- An email to the TiEEdu team when a request arrives. For now, admins check the tab.
- Revenue share terms are owner copy. The sell page only says "as agreed when a deal is made".
