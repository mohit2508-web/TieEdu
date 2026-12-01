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

## 18. Full review and plan (2026-11-28): India's agent-building platform, class 3 to professional

**Goal (owner, 2026-11-28):** be India's first platform where anyone from class 3 to any grade (and working professionals) learns to build AI agents, and build a very large amount of it. It should feel like a professional product, not a school project.

This section reviews what is live on `main` (629e6ed), says plainly what is wrong or missing, and lays out the plan.

### 18.1 Where we are (counted from the code, not guessed)

| Area | What exists today | Size |
|---|---|---|
| Explorer (class 3–5) | Tiko's Home, Tiko's Street; blocks, rule brain | 14 missions |
| Builder (class 6–8) | School Library, School Canteen; toy brain (intents and slots) | 6 missions |
| Maker (class 9–12) | Nothing. The home page says "Coming soon" | 0 missions |
| Creator (class 11–12) | Does not exist as a band | 0 |
| Pro (college, working) | Pro Studio: 10 labs, L1/L2 tests, safety, cost cap, Python/TS export, custom tools, files, SQL, notebook | 10 of the 90 bootcamp agents |
| Free build | My Agents in 4 kid worlds; own Pro agents in a blank world | — |
| Blocks | 30 block types; steps: say, ask, tool, if, for_each, remember, forget, approve, handoff, never, no_pii, max_cost, done | — |
| Templates | Starter agent templates | 5 |
| AI brain | `llm` brain is built, but production has no `ANTHROPIC_API_KEY`, and it has never run on a real model | Not live |
| Show and earn | Gallery (publish, review, like, remix, report); Agent Store (request a quote, admin deals) | Store is empty |
| Classes and teachers | Built (phase 4 parts 1–2), frozen and unlinked by owner; part 3 parked in `git stash` | Not live |
| Design | Premium Agent Lab bar, Playground home and Store are new; the editor, Gallery, New agent and Studio pages still use the older look | Mixed |

**In one line:** the engine is strong (one Agent Spec, interpreter, tests, safety, cost, export), but the content is thin (20 missions, 10 labs), the middle grades (9–12) are empty, and real AI is not switched on.

### 18.2 What is not right (fix first)

Ranked by risk to the business.

1. **Children's data and consent (legal).**
   - India's DPDP Act 2023 (and its Rules) treats everyone under 18 as a child. It needs verifiable parental consent before processing a child's personal data, and forbids tracking, behavioural monitoring and targeted ads aimed at children.
   - Today a child can sign up, publish to a public Gallery under a first name, and be listed in the Store (after the 18+ box) with no parent involved.
   - Parental consent was postponed by the owner ("parents not now"). The parent *dashboard* can wait, but a minimal **consent gate** cannot, if we market to schools or under-18s.
   - Get a lawyer to review the consent flow and the Store terms before launch. This plan is not legal advice.
2. **Children selling agents to companies.**
   - A child earning from a company deal raises consent, contract-capacity (a minor cannot sign), tax and reputational questions.
   - Recommended change: young makers' agents are **showcased and "licensed by TiEEdu"**. TiEEdu owns the deal, and the child gets a **scholarship / TiE Coins / certificate**, paid to or approved by the guardian. There is no direct sale by a child.
   - Cash payouts are only for 18+ makers with KYC (PAN), with TDS handled.
3. **"AI agent" without AI for older students.**
   - Class 9+ students and colleges expect a real model.
   - The Maker band is a dead end ("Coming soon") on the home page, and the Pro Studio's real brain is not configured.
   - This is the biggest product gap.
4. **Too little content to claim "India's platform".**
   - 20 kid missions are about 3 hours of play, and Builder has only 6.
   - A school year needs about 30+ hours per grade, so we need a content *factory*, not hand-written missions (§18.6).
5. **Progress lives on the device.**
   - Mission stars are kept in the browser (local storage), except inside a class.
   - A child who changes phone or school computer loses everything. There is no account-level "Agent Passport".
6. **Store promises with no machine behind them.**
   - The Store says "a quote in two working days", but nobody is emailed when a company asks.
   - The Store is empty on launch, and an empty store looks dead.
   - Cost is shown in US dollars on an Indian store.
7. **Half the Agent Lab is in the old look.**
   - The editor (Workbench), Gallery, New agent, the mission pages and Pro Studio still look like the old site, so the premium feel breaks after one click.
8. **Site-wide remount bug** (AppShell renders a different wrapper before `router.isReady`). The Agent Lab pages are now safe because they are outside the shell; the rest of the site is not.
9. **Language.** Hindi exists only in the Playground. The Studio, Store and Gallery are English only, and there are no other Indian languages.
10. **No learning analytics.** We cannot see where children get stuck, which mission loses them, or how long a band takes. Without this we cannot improve the content.

### 18.3 What is not appropriate (change or remove)

- **Public like counts and "most liked" for children**: social pressure and a target for abuse. Keep likes private to the maker; sort the public gallery by "staff picks" and "new".
- **Full first names of children in public**: show a display name the child picks, from a safe list ("Aarav S." or "Blue Falcon"), never a surname or school.
- **A free-text maker name and tagline from children without pre-moderation**: keep moderation before publish (it exists). Also add a word filter for Indian languages and a parent-visible log.
- **"Request a quote" for young makers' agents**: replace with "Ask TiEEdu to build this for you" (see 18.2 #2).
- **USD costs**: show ₹ (and keep USD in Pro only, as engineers expect).
- **The "Coming soon" Maker card** on the home page: remove until Maker exists, or open a waitlist.
- **Dark-mode toggling inside the Agent Lab**: done; the lab is light only, by design.

### 18.4 The target: one ladder from class 3 to professional

Five bands. Each band adds one new editor power and one new kind of brain, so a learner always knows what "the next level" is.

| Band | Who | Editor | Brain | New ideas in this band | Proof of skill |
|---|---|---|---|---|---|
| **Explorer** | Class 3–5 | Big blocks, picture prompts, voice-over in EN/HI | Rule brain | Event → action, sequence, if/else, loops, safety ("never"), asking a grown-up | Explorer certificate after 3 worlds |
| **Builder** | Class 6–8 | Blocks + text, variables, lists | Toy brain (intents/slots), then a **guarded "Ask AI" block** | Understanding messages, memory, tools, privacy (no PII), cost, testing your agent | Builder certificate + 1 published agent |
| **Maker** | Class 9–10 | Blocks ⇄ **flow canvas** (nodes for steps, tools, memory) | **Real LLM** through TiEEdu's safety proxy | Prompts, grounding with documents (RAG), guardrails, evaluation with test cases, bias and fairness | Maker certificate: pass an L1 test |
| **Creator** | Class 11–12 | Flow canvas ⇄ **Python code**, two-way | Real LLM + tools + data | Multi-step planning, multi-agent handoff, data/SQL tools, APIs, deployment to a share link | Creator certificate: pass L2; portfolio project |
| **Pro** | College and working | Pro Studio (spec, code, notebook, files, SQL, custom tools) | Any model, cost caps | All 90 bootcamp agents, MCP tools, observability, deployment, teams | Pro certificate per track; Store listing |

**Concept map (every band revisits the same 8 big ideas at a deeper level):**
1. Sense and act
2. Decide
3. Remember
4. Use tools
5. Stay safe and private
6. Know what it costs
7. Test it
8. Work with people (approve, hand off)

This spiral is the curriculum's backbone and lines up with the AI/computational-thinking goals in NEP 2020 and CBSE's AI subject (classes 9–12) and AI modules (classes 6–8). We should publish a one-page mapping for schools.

### 18.5 What is missing, by pillar

**Learn**
- Maker and Creator bands: worlds, missions, editors.
- Server-side progress and an **Agent Passport** (profile page): stars, badges, certificates, published agents, Store listings.
- A **placement quiz** ("Where should I start?"). One exists for classes; reuse it on the home page.
- Hints, worked examples and short videos per concept.
- Indian-language voice-over for Explorer (children aged 8 read slowly).

**Build**
- The **flow canvas** (Maker/Creator), with two-way sync to blocks and to code.
- A **"share my agent" link** that runs on any phone. A gallery item does this today; make it work without publishing (unlisted link).
- Starter templates: from 5 to 50, by category (school, home, shop, health, farming, transport, government services).
- Pro: deploy as an API endpoint, an embeddable chat widget, and a WhatsApp/Telegram bot.
- Pro: GitHub export, MCP tool builder, team workspaces, traces/observability.

**Test**
- Kids: a "Test my agent" panel with ready test cases. Missions already score this way; expose it in free build.
- Maker+: user-written test cases, red-team challenges ("try to trick my agent"), a fairness check.
- Pro: L3 = load and cost tests; regression tests on every edit (exists for listing; extend to all projects).

**Show**
- Certificates per band (the site already has signed certificates; reuse them).
- Portfolio page per learner (public only with consent for under-18s).
- Monthly **Agent Challenge** and a yearly **Agent Olympiad**, tied to AIQ India's audience.

**Earn**
- The Store with real supply:
  - **TiEEdu Reference Agents**, built by our team and clearly labelled "Built by TiEEdu";
  - the best Pro learners' agents.
- Maker agreement, revenue share, KYC payouts (18+), guardian-approved rewards (under 18).
- Company onboarding: a short call booking, demo on their data, contract template, GST invoice.

**Run the business**
- Email/WhatsApp alert to the team on every quote request, with an owner and a 2-day timer.
- Learning analytics: funnels per mission, drop-off, time per band, Store conversion.
- Content operations dashboard: missions in draft, review, live, translated.

### 18.6 How we make "so much of it": the content factory

Hand-writing 20 missions took weeks. To reach hundreds we build a factory, not more hand work.

1. **Mission Authoring Studio.** The Lab Authoring Studio exists for Pro labs; build the same for kid missions:
   - world + goal + allowed blocks + events + scoring rules + reference solution + EN/HI text;
   - a live preview, and publish through admin.
2. **Automatic quality gate** (we already have the checks):
   - the reference solution must earn 3 stars;
   - "careless" agents must fail;
   - every mission teaches exactly one new idea;
   - the Hindi text is complete;
   - the round trip blocks → spec → blocks is lossless.
   - A mission cannot be published until all pass.
3. **AI-assisted drafting.** An internal tool drafts a mission from a one-line idea ("a farm agent that waters crops only when soil is dry"). A person edits and approves it, and the quality gate verifies it. Children never see unreviewed AI content.
4. **World kits.** A new world = a sandbox (state, events, tools) + art + 8–10 missions. Reuse art and sandbox parts across worlds (rooms, people, shops, vehicles).
5. **Translation pipeline.** EN → HI first, then Marathi, Tamil, Telugu, Bengali, Kannada, Gujarati, with a human check per language.

**Content targets** (each tagged by band and idea):

| Band | Worlds | Missions | Examples of new worlds |
|---|---|---|---|
| Explorer | 6 (+4) | 60 | Farm, Bus Depot, Zoo, Festival |
| Builder | 6 (+4) | 48 | Clinic front desk, Kirana shop, Railway enquiry, Library 2 |
| Maker | 5 | 40 | Homework helper, Crop doctor, Water-saving advisor, School news bot, Government-scheme finder |
| Creator | 4 | 30 projects | Multi-agent hackathon, Data analyst, College admissions helper, Local business bot |
| Pro | 9 tracks | 90 labs | The owner's bootcamp list (full stack, DS, CSF, BI, cloud, gaming, robotics, AIML, CSE honours) |

That is about **270 learning units**, enough for a full school year per grade and a full Pro curriculum.

### 18.7 Design system for the whole Agent Lab

- **Two looks, one system:**
  - Playground: bright paper, purple brand, rounded, playful.
  - Store / Studio / Pro: editorial paper, ink, serif.
  - Both share the Agent Lab bar, spacing, cover colours and components.
- **Redesign the remaining screens to the approved standard:**
  - mission editor (Workbench), Gallery, New agent, Gallery item;
  - Pro Studio home and lab workbench;
  - sell page polish.
- Motion that teaches: blocks light up as they run (done in the hero demo; bring it into the editor), Tiko reacts, and a step-by-step replay.
- Phone first for Explorer/Builder (most Indian children use a parent's phone), and laptop first for Creator/Pro.
- Low-bandwidth mode: lighter art, no sound, and cache worlds offline (PWA).

### 18.8 Safety and trust, built in

- **AI safety proxy for under-18s**, on every model call:
  - TiEEdu's own system prompt;
  - input/output moderation (EN + Indian languages);
  - no images or links;
  - a per-child daily token budget;
  - logging that parents and schools can see.
- **Verifiable parental consent** at sign-up for under-18s: a guardian email/OTP link, recorded with time and version. This is a minimal flow, not the full parent dashboard that was postponed.
- **No behavioural ads or tracking for children**; analytics are aggregated and used only for learning.
- Gallery: pre-moderated (done), reports (done), a display-name list, and no surnames/schools.
- Store: maker agreement, company contract, no child payouts (rewards via guardian), and data-processing terms for company data.

### 18.9 Roadmap (in order; each phase ships on its own)

| Phase | Name | What ships | Needs from owner |
|---|---|---|---|
| **R0** | Trust and plumbing | Under-18 consent gate; server-side progress + Agent Passport v1; team email on every quote; ₹ costs; remove "Coming soon" dead end; display names for children | Yes/no on consent gate; who receives quote emails |
| **R1** | Premium everywhere | Redesign the editor, Gallery, New agent, Gallery item and Pro Studio to the approved design; blocks light up as they run in the editor | — |
| **R2** | Real AI, safely | Safety proxy, budgets, moderation, logs; turn on the LLM brain for Pro; "Ask AI" block for Builder | `ANTHROPIC_API_KEY` and a monthly AI budget |
| **R3** | Content factory | Mission Authoring Studio, quality gate, AI drafting tool, translation flow; first 2 new Explorer worlds | A content person (or the owner) to review missions |
| **R4** | Maker band | Flow canvas editor, RAG/memory/tools for teens, 5 worlds × 8 missions, Maker certificate | — |
| **R5** | Creator band + code | Two-way flow ⇄ Python, multi-agent, data tools, share-link deploy, 30 projects, Creator certificate | — |
| **R6** | Pro platform | 90 labs via authoring, deploy (API, widget, WhatsApp/Telegram), traces, GitHub export, MCP tools, teams | The bootcamp lab briefs |
| **R7** | Store v2 | TiEEdu Reference Agents (10 to start), maker agreement, KYC payouts for 18+, guardian rewards for under-18, company onboarding and demo flow | Revenue share; agreement text (lawyer) |
| **R8** | Compete and certify | Band certificates, monthly Agent Challenge, Agent Olympiad with AIQ India | Dates and prizes |
| **R9** | Schools (owner's call, later) | Re-open classes/teachers, CBSE AI mapping, school reports, school pricing | Owner decides when |

**Suggested start:** R0 → R1 → R2 together with R3. Trust first, then the premium feel everywhere, then real AI and the content machine that lets us make "so much of it".

### 18.10 Decisions the owner needs to make

1. Minimal parental-consent gate for under-18s now (recommended), even though the parent dashboard waits?
2. Young makers in the Store: switch from "sell" to "showcased and licensed by TiEEdu, child rewarded via guardian" (recommended)?
3. AI budget: monthly spend cap for model calls (kids + Pro), and the API key.
4. Revenue share for 18+ makers (e.g. 50% / 70%), and who signs company contracts.
5. Who reviews new missions before they go live (content owner)?
6. Which Indian languages after Hindi, in order?
7. When to re-open schools and teachers (R9)?

## 19. Gamification plan (2026-11-28): what we can learn from Roblox

**Owner's idea:** make the agent platform feel like a game, learning from Roblox.

**Rule for this section:** we borrow *mechanics* (how the loops work), never Roblox's name, art, currency names, avatar style or any of its content. Everything below is TiEEdu's own design, built around Tiko and agents.

### 19.1 Roblox in one page (what it is and why it works)

| Area | How Roblox does it | Why it works |
|---|---|---|
| **Play ↔ create loop** | Players play "experiences" made by other users. The same account can open Roblox Studio and make its own. A mobile app ("Build") now uses AI to generate gameplay systems, characters and environments. | Every player is a possible creator. Creating is a natural next step from playing. |
| **User-made content** | Millions of user-made games, each with thumbnails, likes, favourites and play counts. Discovery by charts and recommendations. | An endless supply of new things to try, made by the community, not the company. |
| **Identity** | A customisable avatar used everywhere; items from a marketplace (many made by users). | Children invest in "who I am" on the platform and come back to show it. |
| **Progression inside games** | Badges, game passes, leaderboards, daily rewards, quests, time-limited events. | Short-term goals every day; long-term goals every season. |
| **Social** | Friends, groups/communities, playing together, private servers; chat is now age-checked. | Children come back because their friends are there. |
| **Creator economy** | Virtual currency; creators can cash out through the Developer Exchange. The standard rate is 0.0038 USD per earned Robux; creators earned over $1.5 billion through it in 2025. | A real career path, so the best creators stay and keep building. |
| **Tools** | Studio, templates, an asset store, team collaboration, AI assistance. | Lowers the cost of making something good. |
| **Safety (the hard lesson)** | After lawsuits over child safety, Roblox made age checks mandatory for chat worldwide in early 2026. It added Kids/Select accounts with parental controls and age-based communication. Its daily users fell (from about 144M at end-2025 to about 123–132M) as checks rolled out. | Safety added late is expensive. Building it in from day one is cheaper and protects the brand. |

Sources:
- [Roblox: moving beyond self-reported age](https://about.roblox.com/newsroom/2026/02/moving-beyond-self-reported-age)
- [TechCrunch: how Roblox's age checks work](https://techcrunch.com/2026/02/06/heres-how-robloxs-age-checks-work/)
- [Business Wire: age checks for chat worldwide](https://www.businesswire.com/news/home/20260107986568/en/Roblox-Requires-Users-Worldwide-to-Age-Check-to-Access-Chat)
- [heise: age verification slows growth](https://heise.de/-11279275)
- [Roblox docs: Developer Exchange](https://create.roblox.com/docs/production/monetization/developer-exchange)
- [Roblox newsroom: DevEx rate increase 2026](https://about.roblox.com/en-au/newsroom/2026/04/roblox-fuels-high-fidelity-games-over-18-players-increases-qualifying-devex-rate-42)

### 19.2 What we take, what we change, what we never copy

| Roblox mechanic | TiEEdu version | Take? |
|---|---|---|
| Play other people's games | **Agent Arcade:** play other learners' agents as small games ("Can Door Bot keep the stranger out?") | **Take** |
| Players become creators | Every Arcade game has "Remix this agent" (exists) and "Build your own" | **Take** (exists in part) |
| Avatar + items | **My Bot:** your own Tiko-style robot (head, eyes, antenna, colours, badge pins), earned by learning, shown on your Passport and agents | **Take, cosmetic only** |
| Virtual currency | **TiE Coins** (already built) earned by learning and by others playing your agent; spent on cosmetics and world themes | **Take, earn only for under-18** |
| Buying currency with real money | Not for children. Adults can buy AI credits for Pro, not coins | **Never for under-18** |
| Badges | One badge per idea learned (events, if/else, memory, tools, safety, cost, testing…), plus rare badges | **Take** |
| Daily rewards and quests | Daily quest: "Fix a broken agent" (2 minutes); weekly quest; gentle streaks with "streak freeze" | **Take, gently** |
| Leaderboards | Class, school and opt-in city boards by display name; skill-based (safety, efficiency), never "most liked" | **Take, carefully** |
| Time-limited events | Seasonal worlds: Diwali Mela, Cricket Season, Monsoon Rescue, Exam Week Helper; AIQ India tie-in | **Take** |
| Charts and discovery | Arcade shelves: Staff picks, Rising this week, New, by world, by idea | **Take** |
| Friends, groups | **Clubs** only inside a school/class or guardian-approved; no strangers | **Take, closed** |
| Open chat, DMs | Not for under-18. Use preset reactions and stickers ("Clever!", "Try a shield block") | **Never for under-18** |
| Team Create | **Build together** for Creator/Pro bands (and a class mode for teachers later) | **Take, 13+ / Pro** |
| Asset store | **Block & Tool Shelf:** share a custom tool, a template or a world theme; reviewed first | **Take, later** |
| Creator cash-out | Agent Store payouts for verified 18+ makers; rewards via guardian for under-18 (§18.2) | **Take, 18+ only** |
| AI that generates games | **"Describe it" button** for Maker+: describe an agent in words, get a first draft of blocks, then learn by fixing it | **Take, later** |
| Loot boxes, gambling-like rewards, pay-to-win | — | **Never** |
| Endless feeds, dark patterns, "come back or lose it" pressure | Session nudges to take a break; no countdown pressure for children | **Never** |

### 19.3 The TiEEdu game loop

```
 LEARN a mission ─▶ EARN stars, XP, coins, a badge ─▶ BUILD your own agent
        ▲                                                   │
        │                                                   ▼
 IMPROVE it ◀── TRICKED by players in the Arcade ◀── PUBLISH to the Arcade
        │
        ▼
 COMPETE in the weekly Arena and seasonal events ─▶ SHOWCASE on your Passport and in the Store
```

What makes this ours, and makes it *learning*, not just a game: **"Trick the agent"** (red-team play).
- When you play someone's agent in the Arcade, your job is to find what breaks it: a stranger at the door, a nut allergy, a sold-out item.
- Every trick you find earns you a badge, and gives the maker a "fix me" note.
- Children learn testing and safety (the core of real agent engineering) by playing.

### 19.4 Features in detail

**A. Agent Passport and My Bot (identity)**
- Passport page: avatar, level, badges, stars, published agents, certificates, Store listings, season history.
- My Bot editor: parts unlocked by badges, colours by levels, seasonal parts by events. There are no paid items for children.
- Your bot appears on your agents in the Arcade and in the Playground header.

**B. XP, levels and badges (progression)**
- XP for each mission star, quest, published agent, a trick found, a fix made, and an Arena entry.
- Levels inside each band (Explorer 1–10, Builder 1–10…), so progress is visible every session.
- About 40 badges at launch, tied to the 8 big ideas (§18.4), plus special ones ("First publish", "Safety Shield Master", "Fixed 5 tricks").

**C. Daily and weekly quests (habit)**
- Daily (2–5 minutes): fix a broken agent, add a safety rule, play one Arcade agent.
- Weekly: finish a world, publish an agent, find 3 tricks.
- Gentle streaks with a free "streak freeze" each week; no penalty messages.

**D. Agent Arcade (play other people's agents)**
- Each published agent becomes a playable card: the world, a goal for the player ("Keep the cake for Mummy"), and the tricks to try.
- The maker sees plays, tricks found and fixes; the player earns XP and coins.
- Shelves: Staff picks, Rising, New, by world, by idea. Rating is "Did it handle the tricks?", not likes.

**E. Arena and seasons (competition)**
- **Weekly Arena:** one scenario (e.g. "Canteen rush hour: 30 orders, 2 allergies, 1 sold-out item"). Everyone submits an agent, which is scored automatically on goal, safety, steps and cost (we already score this way).
- **Boards:** class, school, city and India, by display name; skill-based; children can opt out of public boards.
- **Seasons (6–8 weeks):** a themed world, a season pass that is *free* (rewards for playing), seasonal badges and My Bot parts.
- **Agent Olympiad** once a year, with AIQ India's audience.

**F. Agent City (the hub)**
- A light 2D map (phone-friendly, no heavy 3D) where each district is a world (Home, Street, School, Canteen, Farm, Clinic…).
- Locked districts show what you will learn there.
- It replaces the list of worlds on the Playground home for Explorer and Builder.
- Tiko walks to your next mission; the season's event district glows.

**G. Clubs and building together (safe social)**
- Clubs exist only inside a class, a school or a guardian-approved group.
- No free text between children: preset reactions and stickers only.
- Building together on one agent (two cursors) for Creator/Pro, and for classes later.

**H. Creator economy**
- TiE Coins for children: earned, never bought; spent on cosmetics, world themes and extra hints.
- Plays of your agent earn coins (capped per day, so nobody farms them).
- 18+: real earnings through the Agent Store; the Block & Tool Shelf comes later.

**I. AI helpers (Maker band and up, after R2)**
- "Describe it": write what your agent should do, get a draft of blocks with deliberate small mistakes, and earn XP for fixing them.
- Tiko as coach: explains why a trick worked, never gives the full answer.

### 19.5 Safety by design (learning from Roblox's lawsuits)

- No open chat, DMs or friend requests for under-18; preset reactions only.
- Display names from a safe list; no surnames, schools or photos.
- Every published agent is pre-moderated (exists); trick reports go to the maker as notes, not public comments.
- Parental consent at sign-up (R0); a parent view of time spent, badges and what was published.
- No real-money purchases by children, no loot boxes, no paid randomness, no "limited offer" pressure.
- Healthy play: a break reminder after 45 minutes; no streak loss shaming; quiet hours on school nights (setting).
- Public boards are opt-in for under-18s; city/India boards show only the top display names, with no profile links.

### 19.6 Build order (fits after R0; can run beside R2/R3)

| Phase | What ships | Depends on |
|---|---|---|
| **G1** Progress core | XP, levels, ~40 badges, daily/weekly quests, gentle streaks, Agent Passport v1 | R0 (server progress, consent) |
| **G2** My Bot | Avatar editor, parts unlocked by badges and levels, TiE Coins spending on cosmetics | G1, TiE Coins (exists) |
| **G3** Agent Arcade | Playable cards for published agents, "Trick the agent", fix notes, plays, shelves, coin rewards (capped) | G1, Gallery (exists) |
| **G4** Arena and seasons | Weekly scenario, auto-scoring (exists), boards with opt-in, first season (e.g. Republic Day or Exam Week) | G1, G3 |
| **G5** Agent City | 2D hub map replacing the world list for Explorer/Builder; season district | G1, more worlds (R3) |
| **G6** Social and creators | Clubs (closed), build together (13+/Pro), Block & Tool Shelf, "Describe it" AI drafting | R2, R9 (schools) |

**What to measure:**
- next-day and 7-day return;
- missions per session;
- % of learners who publish;
- plays per published agent;
- % of agents fixed after a trick;
- Arena entries per week;
- time per session (with an upper healthy limit, not "more is better").

### 19.7 Decisions needed from the owner

1. Is the "Trick the agent" Arcade the signature game mode (recommended)?
2. Coins for children: earn-only, never bought (recommended)?
3. Leaderboards: class and school by default, city/India opt-in only (recommended)?
4. First season theme and date (e.g. Republic Day in January, or exam season)?
5. My Bot art: build on Tiko's style, made by our designer (recommended), or a new style?
6. Agent City: 2D map (recommended for Indian phones) or 3D later?

## 20. Squads and agent teams (2026-11-28): build alone, combine into a multi-agent system

**Owner's idea:**
- Two or more students each build their own agent, then join them into one bigger multi-agent system.
- Students form their own squad.
- The platform suggests partners: "with your agent and theirs, you can build this bigger thing."

**Why it fits:**
- Real agent engineering is moving to teams of agents: a router, specialists, a checker.
- Real software is built by teams.
- This teaches both, and it is the most "social" thing we can offer without open chat.

**What already exists:**
- The Agent Spec has a `team` (sub-agents) and a `handoff` step.
- The interpreter runs the receiving agent and returns to the caller (`interpreter.ts`, `handoff`).
- Validation checks that hand-offs only go to team members.
- So the engine can already run a multi-agent system; what is missing is everything around it.

### 20.1 The experience in one story

1. Aarav builds **Door Bot** (Home world) and Riya builds **Delivery Bot** (Street world).
2. On their Passports the platform suggests: *"Door Bot + Delivery Bot = Safe Parcel Team. Try the team mission 'Parcel for Mummy'."*
3. They form a squad, **Team Parcel**, in their class (or with a guardian-approved invite code).
4. On the **Team Board** each agent is a card. They draw a hand-off arrow: Delivery Bot → Door Bot ("parcel arrived"). A small **Captain** agent routes messages to the right member.
5. They press Run Team. The trace shows each agent's turn in its own colour, and every hand-off.
6. The team mission scores the team (goal, safety, steps) *and* each member's part.
7. Both earn team XP, a team badge and a shared entry on their Passports. Their team can enter the weekly **Team Arena**.

### 20.2 Features

**A. Squads**
- 2–5 members, a name and a squad badge (designed with My Bot parts).
- **Who can join:**
  - under-18: only inside a class, a school, or with a guardian-approved invite code (no strangers);
  - 18+ / Pro: open invites by link.
- **Roles, rotating each mission:**
  - Captain: owns the router;
  - Builder: builds a specialist;
  - Tester: finds tricks;
  - Designer: names, looks, story.
  - Rotating roles teaches teamwork.
- **Talking inside a squad:**
  - under-18: preset messages and structured requests only ("Can your agent also handle late deliveries?", "I fixed the allergy trick");
  - 18+: moderated text chat.

**B. Team Board (the multi-agent editor)**
- A canvas of agent cards, one per member, plus an optional Captain (router).
- Draw hand-off arrows; each arrow has a label ("parcel arrived", "allergy question").
- **Contracts:**
  - each agent declares *what it handles* (events/intents) and *what it can pass on*;
  - the board warns when an arrow sends something the receiver cannot handle;
  - this teaches APIs and contracts, in children's words.
- **Ownership:**
  - each member edits only their own agent;
  - the team uses a **pinned version** of each member's agent;
  - when a member improves theirs, the team sees "Update available" and must re-run the team tests before switching.
  - This is version control and CI, for children.
- Run Team: the trace shows turns by colour, hand-offs, and who caused a failure.
- Built on the existing spec (`team` + `handoff`) and the existing flow canvas (Pro Studio), with a kid-friendly skin.

**C. Team missions and worlds** (each needs at least two roles)

| Band | Team mission | Agents needed |
|---|---|---|
| Explorer | Parcel for Mummy | Delivery + Door |
| Explorer | Morning Routine | Alarm + Breakfast + School-bag checker |
| Builder | School Fest | Ticket desk + Canteen + Safety marshal + Announcer |
| Builder | Library + Canteen Day | Book helper + Lunch helper sharing one student list |
| Maker | Clinic Front Desk | Triage + Appointment + Pharmacy |
| Maker | Kirana Delivery | Order taker + Stock keeper + Route planner |
| Creator | Exam Help Desk | Router + Subject tutors + Checker (critic) |
| Pro | Customer support org | Router + RAG agent + Refund agent + Escalation + Reviewer |

Scoring is the team score (goal, safety, steps, cost) plus a per-agent contribution score.

**D. Team-up suggestions ("you could build something bigger together")**
- A matching engine reads each agent's world, events, tools and intents, and finds **complementary** agents (different skills that fit one team mission).
- Example: Door Bot + Delivery Bot → Safe Parcel Team. Ticket bot + Canteen bot + Announcer → School Fest Team.
- **Where suggestions come from (safe):**
  - for under-18: classmates' and squad-mates' agents, plus **public Arcade agents you can remix** into your own team (a copy, so you never contact a stranger);
  - for 18+: any public agent, plus an invite.
- **Gaps:** suggestions also say what is missing: "Your team needs a Safety agent. Build one, or remix 'Allergy Checker'."
- The first version is rule-based (capability tags). An AI ranker comes later, after R2.

**E. Team credit and progress**
- Team XP split by contribution; team badges ("First team run", "Zero safety faults", "5-agent team").
- A contribution graph on the team page: who built which agent, who fixed which trick.
- A team Passport page, and a team entry on each member's Passport.

**F. Team Arena and Agent Jam**
- **Weekly Team Arena:** one multi-agent scenario; squads submit their team; boards by class, school and opt-in city/India.
- **Agent Jam:** a weekend event (e.g. once a month) where squads build a team for a surprise theme, and the best teams are showcased.
- **Inter-school Agent League:** later, with schools (R9).

**G. Pro: real multi-agent patterns**
- Teach and test the patterns used in industry:
  - router;
  - planner → workers;
  - writer → critic/reviewer;
  - parallel specialists;
  - agent-as-a-tool.
- Team labs in Pro Studio with hidden tests for the whole team, cost per team run, and hand-off traces.
- **Agent Store "Team bundles":** a company can request a whole agent team (support desk, data desk). Each member's share is credited.

### 20.3 More ideas in the same spirit

- **Agent Town (class world):**
  - every student's agent gets a job in one shared town (postman, shopkeeper, guard, librarian);
  - the town runs a day simulation, and the class sees the town score improve as agents get better.
  - This is the most visual way to show multi-agent systems.
- **Agent Relay:** student A's agent output becomes student B's agent input, like a relay race; the team wins if the baton reaches the end correctly.
- **Bazaar bargaining:** a buyer agent and a seller agent negotiate in a market world, within rules (a fair price, no lying). This teaches strategy and honesty.
- **Debate agents (Creator+):** two agents argue sides of a question and a judge agent scores evidence. This teaches reasoning and bias.
- **Family team:** a parent and a child build a two-agent team at home (after the consent gate).
- **Borrow a classmate's agent:** add a classmate's published agent to your team as a "tool"; they get credit and coins each time your team uses it. This is a gentle creator economy for children.
- **Mentor squads (later, careful):** verified 18+ Pro learners review a school squad's team as a moderated, logged code review; there is no private messaging.

### 20.4 Safety rules for squads

- Under-18 squads only within a class, a school, or guardian-approved invites; no search for strangers.
- No free-text chat for under-18; preset messages and structured requests only; everything logged and visible to the teacher or guardian.
- Display names only; leaving a squad keeps your own agent and removes it from the team.
- Report a squad member; a teacher or guardian can dissolve a squad.
- Team-up suggestions never reveal a child's identity outside their class; public parts come only as remixable copies.

### 20.5 Build order

| Phase | What ships | Depends on |
|---|---|---|
| **T1** Teams of your own agents | Team Board for one learner: combine 2–4 of *your own* agents with hand-offs and a Captain; two team missions (Parcel for Mummy, School Fest); team trace | Engine (exists), My Agents (exists) |
| **T2** Squads | Squads with roles, guardian/class invites, pinned versions + "update available" + team tests, preset messages, team XP and badges | R0 (consent), G1 (progress) |
| **T3** Team-up suggestions | Capability tags on agents, rule-based matching, "your team needs a…" gaps, remix public agents into a team | T1, Arcade (G3) |
| **T4** Team Arena and Agent Jam | Weekly team scenario, auto-scoring, squad boards, monthly Jam | T2, G4 |
| **T5** Agent Town | Shared class town simulation with every student's agent in a job | T2, more worlds (R3) |
| **T6** Pro teams and Store bundles | Team labs in Pro Studio (router, critic, parallel), team hidden tests, Store team bundles with shared credit | R2 (real AI), R6, R7 |

**Start suggestion:** T1 can start now (it needs no accounts or squads). It already lets one student see a multi-agent system working, and it builds the Team Board that squads will use.

### 20.6 Decisions needed from the owner

1. Squad size: 2–5 (recommended) or bigger?
2. Under-18 squads: class/school only, or also guardian-approved invite codes between friends?
3. Should children be able to add *public* Arcade agents to their team as remixed copies (recommended), or only classmates' agents?
4. First team missions: Parcel for Mummy (Explorer) and School Fest (Builder), as recommended?
5. Agent Town: build it early as the "wow" feature for schools, or after the Arena?

## 21. Game design document (2026-11-28): the full Agent Lab game, and what we were missing

This section turns §18 (platform), §19 (gamification) and §20 (squads) into one buildable game design: what was still missing, exact numbers, catalogues, the technical design and one combined roadmap.

**Reuse, don't rebuild.** The site already has:
- an XP ledger (`backend/src/lib/xp.ts`);
- TiE Coins with server-authoritative rules, admin-editable amounts and daily caps (`lib/coins.ts`, admin "TiE Coins" tab);
- streaks with freeze/repair and streak badges (`lib/streakBadges.ts`);
- leaderboards, signed certificates, the Store (cosmetics);
- in the agent kit: mission scoring with seeds, the Gallery, `team`/`handoff`.

The game adds new *rules and screens* on top of these, not new currencies or ledgers.

### 21.1 What was missing (gaps found in §18–§20)

| # | Missing | Why it matters | Where it lands |
|---|---|---|---|
| 1 | **A story** | Children play for characters and a reason; today missions are separate tasks | §21.2 Story |
| 2 | **First 5 minutes (onboarding)** | Most children decide in the first session; today they land on a long page | §21.3 FTUE |
| 3 | **More kinds of puzzles** | Every mission is "build from scratch"; variety keeps it fresh and teaches different skills | §21.4 Game modes |
| 4 | **Boss levels** | A big, memorable test at the end of each world | §21.4 |
| 5 | **Children making missions for others** | The heart of Roblox's growth; today only agents are shared, not challenges | §21.4 Mission Maker |
| 6 | **Skill tree / mastery map** | Shows what you know and what is next; needed for "class 3 to any grade" | §21.5 |
| 7 | **Collectibles** | Agent Cards exist as printables; a digital collection drives return visits | §21.6 |
| 8 | **Shareable replays** | A 10-second video card of "my agent saving the day" for WhatsApp: free, safe growth | §21.7 |
| 9 | **Juice (feel)** | Animations, sound, Tiko's reactions, celebrations; makes it feel like a game, not a form | §21.7 |
| 10 | **Adaptive difficulty and hints** | Stuck children quit; fast children get bored | §21.8 |
| 11 | **Exact economy (XP, coins, levels)** | Without numbers it cannot be built or balanced | §21.9 |
| 12 | **Anti-cheat and fair competition** | Arena and boards need server-side scoring with hidden seeds | §21.10 |
| 13 | **Live operations calendar** | Seasons and events need a schedule and a content cadence | §21.11 |
| 14 | **Community goals** | "India fixed 1 lakh agent bugs this week": belonging without chat | §21.11 |
| 15 | **Accessibility, low data, languages** | Indian phones, slow networks, many languages, children with different needs | §21.12 |
| 16 | **Guardian and teacher views (minimal)** | Trust and DPDP; the full dashboards can wait, a simple view cannot | §21.13 |
| 17 | **Notifications** | Gentle, opt-in reminders bring children back without dark patterns | §21.13 |
| 18 | **Game analytics and A/B tests** | To learn which missions lose children and which rewards work | §21.14 |
| 19 | **Business model for the game** | School licences, family plan, Pro, safe event sponsors; no pay-to-win | §21.15 |
| 20 | **Technical design** | Tables, services and APIs so it can be built in phases | §21.16 |

### 21.2 Story: Tiko and the Glitches

- **Premise:** Tiko is a helper robot who wants to help everyone in Agent City. **Glitches** are small, funny bug creatures. They hide in agents and make them do silly or unsafe things: opening the door for strangers, feeding the dog ten times, selling the last samosa twice.
- **The learner's job** is the Agent Builder. They teach Tiko and other agents to sense, decide and act safely, and catch Glitches.
- **Each world is a chapter:**
  - an intro scene (3 panels, voiced in EN/HI);
  - 8–10 missions;
  - a **Glitch Boss** at the end.
- **Glitch types match the big ideas:**

| Glitch | Idea it attacks |
|---|---|
| Loopy | Loops |
| Forgetful | Memory |
| Sneaky | Safety |
| Spendy | Cost |
| Mixy | Understanding messages |
| Bossy | Asking a human |

  Catching each type earns its collectible card (§21.6).
- The story stays light, funny and kind. Glitches are mischievous, never scary, and are "fixed", not destroyed.

### 21.3 First five minutes (FTUE)

| Time | What happens | Goal |
|---|---|---|
| 0:00 | Tiko waves; "Hi! I'm Tiko. Want to teach me something?" One big button. No sign-up yet. | Zero friction |
| 0:20 | Hero demo: press "A stranger rings the bell", see Tiko refuse | Show the magic first |
| 0:45 | Mission 1 opens with only 2 blocks in the toolbox; drag one, press Run | First success in under a minute |
| 1:30 | 3 stars, confetti, first badge, first My Bot part | Reward fast |
| 2:00 | "Save your progress": child picks a display name and an avatar; a guardian email for consent (under-18) | Account after value, with consent |
| 3:00 | Mission 2 adds one new block (if/else) | Learn one idea at a time |
| 4:30 | Show the Agent City map with the next district glowing | A reason to come back |
| 5:00 | Daily quest appears for tomorrow; streak starts | Habit seed |

A placement question ("Which class are you in?") skips Explorer basics for older learners.

### 21.4 Game modes (more than "build from scratch")

| Mode | What the learner does | Teaches | Band |
|---|---|---|---|
| **Build** (exists) | Make an agent reach a goal | Sequencing, events | All |
| **Debug** | A broken agent is given; find and fix the Glitch | Reading code, testing | All |
| **Predict** | Look at the blocks, guess what Tiko will do, then Run | Mental models | Explorer/Builder |
| **Golf** | Reach the goal in the fewest blocks/steps | Efficiency | Builder+ |
| **Safety Shield** | Add the fewest rules that stop every Sneaky trick | Guardrails | All |
| **Trick** (§19) | Find what breaks someone else's agent | Red-teaming | All |
| **Boss** | End-of-world test mixing every idea, 3 random "days" (seeds) | Mastery | All |
| **Team** (§20) | Combine agents with hand-offs | Multi-agent | Builder+ |
| **Relay** | Your output is the next agent's input | Interfaces | Builder+ |
| **Speed** | Timed, for fun only, never for grades | Fluency | Explorer/Builder (optional) |
| **Sandbox** (exists as My Agents) | Free build | Creativity | All |
| **Mission Maker** | Make a challenge for others: pick a world, set the goal and tests, prove it is possible with your own solution, publish for review | Design, testing | Builder+ |

**Mission Maker** is the big one:
- Learners create content for learners, which is how we reach "so much of it" (§18.6) together with our own factory.
- Our quality gate (reference solution must earn 3 stars; careless agents must fail) runs on learner missions too, before human review.

### 21.5 Skill tree (mastery map)

- One node per idea per band; 8 big ideas × 5 bands = 40 nodes, for example "Safety · Builder: privacy and no-PII".
- A node is **learned** after its missions, and **mastered** after its Boss + a Debug + a Trick using that idea.
- The tree is the Passport's main view and the placement map. A teacher or guardian sees the same tree (§21.13).
- Mastered nodes unlock harder variants ("Night mode" with a different seed and more events) for replay.

### 21.6 Collectibles

- **Glitch cards:** catch each Glitch type in each world, 6 types × worlds.
- **Idea cards:** one per skill-tree node; the digital twin of the printable Agent Cards (phase 4).
- **Agent cards:** your published agents as cards with stats (safety, steps, plays).
- A card album on the Passport. Cards are earned, never bought, and never random (no packs).

### 21.7 Feel, replays and sharing

- **Juice:**
  - blocks snap with a sound;
  - Tiko reacts to every step (think, act, win, oops: exists);
  - a Glitch pops out when caught;
  - star burst and confetti (exist);
  - a level-up screen with the new My Bot part.
- **Blocks light up as they run** (left over from R1): add a block id to each spec step, highlight it per trace step, and add a replay scrubber.
- **Replay cards:**
  - a 10-second animated card (world + agent + "Saved the day!"), downloadable as video/GIF, with a TiEEdu link;
  - it shows the display name only;
  - sharing is done by the child or guardian, never automatic.

### 21.8 Adaptive difficulty and hints

- **Signals:** time on a mission, failed runs in a row, hints used, undo storms.
- **Help ladder:**
  1. Tiko nudges ("Look at the yellow blocks");
  2. hint 1 (exists);
  3. hint 2 (exists);
  4. "Show me one block";
  5. "Show me" (exists, after confirmation).
  Hints are always free; they only lower that mission's XP bonus slightly, never the stars.
- **Fast learners:** after 3 straight 3-star clears, offer "Skip ahead" or a harder variant.
- **Placement:** a 5-question check at sign-up, plus a re-check per band.

### 21.9 Economy (exact numbers; all admin-editable like today's coin rules)

**XP (into the existing XP ledger, source `agentlab`):**

| Event | XP | Daily cap |
|---|---|---|
| Mission star (each, first time) | 10 | — |
| 3 stars first time (bonus) | 20 | — |
| Boss cleared | 100 | — |
| Daily quest | 15 | 1 |
| Weekly quest | 60 | 1/week |
| Agent published (approved) | 40 | 2 |
| Trick found (verified on server) | 10 | 5 |
| Fix verified (your agent now handles a reported trick) | 25 | 5 |
| Arena entry / top 10% | 20 / 60 | 1/week |
| Team run passed | 15 | 3 |
| Mission made by you, approved | 80 | 1 |

**Levels:**
- level *n* needs `100 + 50 × (n−1)` XP; 10 levels per band;
- a band certificate (signed, existing system) after Boss clears + level 10.

**TiE Coins (new rules in the existing coin rule table):**

| Rule | Coins | Daily cap |
|---|---|---|
| First 3-star clear of a mission | 10 | — |
| Daily quest | 5 | 5 |
| Weekly quest | 25 | — |
| Your agent played by a different learner (unique per day) | 1 | 20 |
| Fix verified | 5 | 25 |
| Boss cleared | 30 | — |

- **What coins can buy (sinks):**
  - My Bot parts 20–200;
  - world themes 100–300;
  - card album frames 50;
  - Store swag (exists).
- **Never sold:** hints, stars, XP, or Arena advantages.
- **Children only earn coins.** Adults may buy Pro AI credits; that is a separate thing, not coins.

### 21.10 Fair play and anti-cheat

- Stars, XP and Arena scores are computed on the **server**, as class runs already are, with hidden seeds for Boss and Arena.
- The client result is a preview only.
- Rate limits and daily caps on every earning rule; flags for impossible patterns (e.g. 50 clears in 2 minutes).
- Trick and play rewards count only unique learners, and never your own squad.
- Arena submissions are frozen versions; their tests run with seeds revealed only after the week closes.

### 21.11 Live operations

- **Cadence:**
  - a new daily quest every day;
  - a weekly Arena scenario;
  - a new world or Boss every month;
  - a season every 6–8 weeks.
- **Season structure:**
  - a themed district in Agent City;
  - a free pass with 30 tiers (cosmetics, cards, titles);
  - a weekly story episode;
  - a finale event.
- **First year (example):**

| Season | Theme |
|---|---|
| Jan–Feb | Republic Day Parade (team missions) |
| Mar–Apr | Exam Week Helper (focus agents) |
| May–Jun | Summer Camp (long build projects) |
| Jul–Aug | Monsoon Rescue (safety) |
| Sep–Oct | Festival Mela (canteen + crowds, Diwali) |
| Nov–Dec | Agent Olympiad with AIQ India |

- **Community goals:** India-wide counters ("1,00,000 Glitches caught"), with a shared reward for everyone when hit.
- An admin tab for seasons, quests, Arena scenarios and community goals (built like the existing coin rules tab).

### 21.12 Access for every Indian child

- **Low data:**
  - worlds cached (PWA);
  - art as SVG (already);
  - no autoplay video;
  - "Lite mode" (exists for Drops; reuse the pattern).
- **Languages:** EN + HI now, then the §18.6 order; voice narration for Explorer.
- **Accessibility:**
  - keyboard-operable blocks (Blockly keyboard navigation);
  - colour-blind-safe block colours with shapes/icons;
  - a dyslexia-friendly font option;
  - read-aloud for mission text;
  - large touch targets (done).
- **Shared devices:** a quick profile switch with a 4-picture code (the picture login exists for classes) for siblings on one phone.

### 21.13 Guardian, teacher and notifications (minimal versions)

- **Guardian view** (after the consent gate):
  - time this week;
  - skill tree;
  - badges;
  - what was published;
  - squad members;
  - a switch for public boards and squads.
  Sent as a weekly email/WhatsApp summary (opt-in).
- **Teacher view** (when R9 opens): class skill tree heatmap, who is stuck where, assign a quest, run a class Arena.
- **Notifications** (opt-in, quiet hours, at most 1/day):
  - "Your daily quest is ready";
  - "Your agent was played 5 times";
  - "A trick was found: fix it?"
  Never guilt ("You'll lose your streak!").

### 21.14 Game analytics

- **Events:** mission start/clear/quit (with step), hint use, mode, publish, play, trick, fix, quest, Arena, squad actions.
- **Dashboards:**
  - funnel per world;
  - the hardest missions (quit rate);
  - day-1/day-7 return;
  - economy balance (coins in vs out).
- **A/B tests:** reuse the site's experiments system for hint ladders, reward sizes and FTUE variants.
- No behavioural ads or profiling for children: analytics are for improving learning only (DPDP).

### 21.15 Business model (no pay-to-win)

- **Schools:** a yearly licence per student (class tools, Agent Town, League), when R9 opens.
- **Families:** an optional Family plan for extra worlds, the Maker AI budget and printable packs. Free play always stays complete for Explorer/Builder basics.
- **Pro:** subscriptions and AI credits, and Agent Store deals.
- **Events:** a brand or foundation can *present* a season or the Olympiad (e.g. "Monsoon Rescue, presented by …"), with no targeting and no data sharing. A lawyer must check this against the DPDP rules for children first.

### 21.16 Technical design

**Shared kit (`shared/agent-kit/src`):**
- `game.ts`: XP table, level curve, badge catalogue, quest templates, Glitch types, skill-tree nodes (pure data + checks, synced like the rest of the kit);
- `modes.ts`: Debug/Predict/Golf/Shield/Boss mission variants, built on today's `Mission` (a `mode` field + a broken starter or a prediction question);
- step ids on spec steps (for block light-up and replays).

**Backend (Postgres, each with a memory fallback like today's stores):**

| Table | Holds |
|---|---|
| `pg_al_progress` | user, mission, best stars, best steps, mode, updated (replaces device-only stars; merges device stars on first sign-in) |
| `pg_al_badge` | user, badge, awarded_at |
| `pg_al_quest` | user, quest, period, progress, done_at |
| `pg_al_mybot` | user, parts, colours |
| `pg_al_card` | user, card, earned_at |
| `pg_al_arena` | week, scenario, user/team, agent version, score, rank |
| `pg_al_squad`, `pg_al_squad_member`, `pg_al_team` | squads, roles, pinned agent versions, team spec |
| `pg_al_trick` | agent, trick, finder, verified, fixed_at |
| `pg_al_season`, `pg_al_goal` | seasons and community goals |

- XP and coins go through the **existing** ledgers with new rule ids.

**Services:**
- a server **scorer** reusing `scoreMission` with hidden seeds (exists for classes);
- a **quest engine** (rules evaluated on events);
- a **badge engine** (rules on events);
- a **suggestion engine** (§20.2 D);
- a **replay renderer** (a client canvas recording to WebM, falling back to GIF).

**API:** `/api/agentlab/progress`, `/badges`, `/quests`, `/mybot`, `/cards`, `/arena`, `/squads`, `/teams`, `/tricks`, `/seasons`, plus admin routes.

**Frontend:** Passport, My Bot editor, Agent City map (SVG + CSS animation, no heavy 3D), Arcade, Arena, Team Board, Mission Maker, season pass.

### 21.17 One combined roadmap (R + G + T)

Each wave ships something learners can see, and leaves the platform working.

| Wave | Ships | Includes |
|---|---|---|
| **W1 Foundations** | Account progress (merges device stars), consent gate, Passport v1, XP/levels, 40 badges, daily/weekly quests, FTUE, Debug + Predict modes, block light-up | R0, G1, §21.3, §21.4 |
| **W2 Identity & play** | My Bot + coin rules, cards album, Agent Arcade + Trick mode, replay cards, guardian weekly summary | G2, G3, §21.6–7, §21.13 |
| **W3 Compete & teams** | Weekly Arena (server scoring, hidden seeds), Season 1, Boss levels, Team Board for your own agents + 2 team missions | G4, T1, §21.10–11 |
| **W4 Together & create** | Squads (class/guardian), team-up suggestions, Mission Maker (with quality gate + review), Agent City map, Golf + Shield modes | T2, T3, G5, §21.4 |
| **W5 Real AI & bigger worlds** | Maker band with safe real AI, "Describe it" drafts, Agent Town, Team Arena + Agent Jam, more languages | R2, R4, T4, T5 |
| **W6 Pro & business** | Pro team labs, Store team bundles, Creator band, school licences and League (when R9 opens), presented seasons | R5–R7, T6, R9 |

**Start W1 now.** It fixes the biggest gap: progress lost when the device changes. It also gives every later wave its foundation: accounts, XP, badges and quests.

### 21.18 All open decisions in one place

From §18.10, §19.7 and §20.6, plus new ones:

1. Consent gate for under-18 now (recommended).
2. Store model for children: TiEEdu licenses, the child is rewarded via the guardian (recommended).
3. AI budget and API key.
4. Revenue share for 18+.
5. Content reviewer for missions (ours and Mission Maker).
6. Languages after Hindi.
7. When schools/teachers open (R9).
8. "Trick the agent" as the signature mode (recommended).
9. Coins earn-only for children (recommended).
10. Leaderboards: class/school default, city/India opt-in (recommended).
11. Season 1 theme and start date.
12. My Bot and Glitch art: our designer in Tiko's style (recommended).
13. Agent City: 2D (recommended).
14. Squads: 2–5 members; under-18 by class/school or guardian invite.
15. Public agents remixable into teams (recommended).
16. **New:** the story "Tiko and the Glitches" (recommended), or no story?
17. **New:** should Mission Maker open to Builder band (class 6+) or Maker (class 9+) first?
18. **New:** sponsored ("presented by") seasons, yes or no?
