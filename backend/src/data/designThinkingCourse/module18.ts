// Module 18 — Agile methodology (book Unit 18, pp. 155-160).
import { dtModule } from './helpers';

export const module18 = dtModule(
  18,
  'Agile Methodology',
  'The four values and twelve principles of Agile, what an Agile team looks like, how work flows in two-week iterations, and why it reduces risk.',
  [
    {
      id: 'dt-l18-1',
      title: 'Four values and twelve principles',
      summary: 'People, working products, collaboration and flexibility — and the principles behind them.',
      simple:
        'Agile means building in small pieces, showing them to customers often, and changing course when needed. It values people talking to each other, working results, teamwork with clients and being flexible.',
      minutes: 10,
      learn: ['State the four Agile values', 'Summarise the twelve principles in plain words'],
      body: `### The four values
Agile places more emphasis on:
1. **Individuals and interactions** — rather than processes and tools.
2. **Working software / digital products** — rather than comprehensive documentation.
3. **Collaboration with clients** — rather than contract negotiation.
4. **Responding flexibly to useful change** — rather than strictly following a fixed plan.

### The twelve principles, in plain words
1. Satisfy customers through **early and continuous delivery**.
2. Deliver working prototypes **frequently**, in short timescales.
3. **Welcome changes** that give clients a competitive advantage.
4. Product developers and marketing people **collaborate continually**.
5. Build **cross-functional teams of motivated people**; give them a good environment, support and **trust**.
6. Communicate **face to face**.
7. The **working product** is the main measure of progress.
8. Developers, stakeholders and users work at a **steady, sustainable pace**.
9. Pursue **excellence** in design and development.
10. Keep it **simple** — cut complexity.
11. The best designs come from **self-organised teams**.
12. The team **reflects regularly** on its performance and **adjusts its behaviour**.`,
      card: [
        'Values: people and interaction, working products, client collaboration, flexibility.',
        'Deliver early and often; welcome change.',
        'Working product = measure of progress.',
        'Self-organised teams, face-to-face talk, regular reflection.',
      ],
      quiz: [
        [
          'Agile values responding to change over…',
          ['Following a fixed plan', 'Talking to customers', 'Working products', 'Teamwork'],
          0,
          'Flexibility over strict adherence to a plan.',
        ],
        [
          'What is the main measure of progress in Agile?',
          ['The working product', 'Pages of documentation', 'Hours worked', 'Number of meetings'],
          0,
          'The product under development is the principal indicator.',
        ],
        [
          'According to Agile, the best designs emerge from…',
          ['Self-organised teams', 'Strict top-down orders', 'External consultants only', 'Contracts'],
          0,
          'Self-organised teams produce the best architecture.',
        ],
      ],
    },
    {
      id: 'dt-l18-2',
      title: 'The Agile team',
      summary: 'Size, qualities, and the core, support and leadership teams.',
      simple:
        'An Agile team is small (5 to 9 people), mixes different skills, works on one job, makes its own decisions, and is built on trust and respect. Around it are helpers and leaders who guide the bigger picture.',
      minutes: 9,
      learn: ['List the characteristics of an Agile team', 'Describe the three types of Agile teams'],
      body: `### Characteristics of an Agile product team
- **5–9 members**.
- **Cross-functional** — members from different disciplines.
- **Dedicated** to a single task.
- **Empowered** to make decisions.
- Members **trust** and **respect** each other.
- They are **empathetic** to each other's needs and problems.
- They are **open** — receptive to others' views and transparent about their own.
- They have the **courage** to face critical situations.

### Three types of Agile teams
| Team | Role | Composition |
|---|---|---|
| **Core team** | Does the **bulk of the work**. | Cross-functional experts in product design, development, quality control and marketing. |
| **Support team** | **Supports** and gives insight to the core team. | Agile expert / Agile team coach, subject-matter experts. |
| **Leadership team** | Provides **strategic governance** and leads the organisation towards outcomes. | Steering committee members, Agile enterprise coach, internal evaluators. |`,
      card: [
        'Agile team: 5–9 members, cross-functional, single task, empowered.',
        'Qualities: trust, respect, empathy, openness, courage.',
        'Core team does the work; support team coaches and advises; leadership team governs.',
      ],
      quiz: [
        [
          'What size is a typical Agile product team according to the book?',
          ['5–9 members', '1–2 members', '20–30 members', '100 members'],
          0,
          'The team consists of 5–9 members.',
        ],
        [
          'Which team includes the Agile coach and subject-matter experts?',
          ['Support team', 'Core team', 'Leadership team', 'Customer team'],
          0,
          'The support team provides insight to the core team.',
        ],
      ],
    },
    {
      id: 'dt-l18-3',
      title: 'How work flows: backlog, iterations, stand-ups and retrospectives',
      summary: 'The Agile cycle, a simple task board, its benefits, and a dairy-farming manual built chapter by chapter.',
      simple:
        'List everything the product needs. Work in two-week rounds. Meet daily: what did we do, what is next, what is blocking us? Show the result to users, then talk about what went well and what to fix — and repeat.',
      minutes: 12,
      learn: ['Describe the product backlog and two-week iterations', 'Run a daily meeting and a retrospective', 'List the benefits of Agile'],
      body: `### The cycle
1. The product manager writes every required feature, in detail, in the **product backlog**, with instructions for developers.
2. Work is split into **iterations** of **two weeks** each.
3. **Iteration planning:** developers choose which backlog tasks to do in this iteration, and how.
4. **Daily meeting:** What have we achieved since last time? What must we achieve by next time? What is **blocking** us? How can we overcome it?
5. **Track work** on four columns: **To do → In progress → In testing → Done**.
6. **Showcase:** at the end of each iteration, show the completed work to **users and stakeholders**.
7. **Retrospective:** What went well? What didn't? What issues are still puzzling us?

### Benefits
- **Collaborative change:** keep adapting features with clients as needs change.
- **Quality:** constant focus on technical excellence and good design.
- **Continual appraisal:** catch errors **early**, so problems don't pile up at the end.
- **Less complexity:** remove what is superfluous → higher quality and productivity.
- **Process improvement:** the team regularly reflects on how to be more effective.
- **Iterative development (sprints):** continuous improvement from feedback.
- **Adaptability:** customised, demand-driven products.
- **Cross-functional teams:** faster decisions, many viewpoints.
- **Continuous delivery and risk management:** working pieces delivered and tested often — **reducing the risk of large-scale failure**.`,
      diagram: {
        title: 'One two-week iteration',
        mermaid: `flowchart LR
  B[Product backlog] --> P[Iteration planning]
  P --> D[Daily meetings<br/>To do / In progress / Testing / Done]
  D --> S[Showcase to users]
  S --> R[Retrospective]
  R --> P`,
      },
      example: {
        title: 'A dairy-farming manual, built the Agile way',
        text: `An instructional designer had to create a **digital manual** for community trainers who teach dairy farmers. He first **talked with the trainers** to understand their needs. He wrote a **rough draft of chapter 1**, got the trainers' feedback and revised it. He repeated this for every chapter — draft, discuss, revise — and got **each chapter's final draft approved** by the trainers and the institute's director **before moving to the next**. Collaboration with the client, small increments and continuous feedback: Agile in practice.`,
      },
      tryIt: {
        title: 'Run your own iteration',
        prompt: 'Plan a small personal project (organising a family event) as one "iteration": write a backlog of 6 tasks, put them on a To do / In progress / Testing / Done board, and after a week hold a two-minute retrospective with the three questions.',
      },
      card: [
        'Backlog → two-week iterations → daily meetings → showcase → retrospective.',
        'Daily meeting: achieved, next, blockers, how to unblock.',
        'Board: to do, in progress, in testing, done.',
        'Frequent delivery and testing reduce the risk of large-scale failure.',
      ],
      quiz: [
        [
          'How long is each iteration in the book\'s description?',
          ['Two weeks', 'One day', 'Six months', 'One year'],
          0,
          'Each iteration is of two weeks duration.',
        ],
        [
          'Which question is NOT part of the daily meeting?',
          ['What is our share price?', 'What have we achieved?', 'What is blocking us?', 'What must we achieve next?'],
          0,
          'The daily meeting covers achievements, next steps and blockers.',
        ],
        [
          'What happens in a retrospective?',
          ['The team discusses what went well, what didn\'t, and open issues', 'Users test the final product', 'The backlog is deleted', 'Salaries are reviewed'],
          0,
          'Retrospectives review the last iteration.',
        ],
      ],
    },
  ],
  [
    ['Which is one of the four Agile values?', ['Individuals and interactions over processes and tools', 'Documentation over working products', 'Contracts over collaboration', 'Plans over change'], 0, 'People first.', 'easy'],
    ['Agile prefers communication that is…', ['Face to face', 'Only by email', 'Only written reports', 'Annual'], 0, 'Face-to-face is best.', 'easy'],
    ['Cross-functional means team members…', ['Come from different disciplines', 'All do the same job', 'Work alone', 'Are all managers'], 0, 'Different skills in one team.', 'easy'],
    ['The leadership team in Agile is responsible for…', ['Strategic governance', 'Writing code', 'Coaching only', 'Testing only'], 0, 'Governance and direction.', 'medium'],
    ['Where are all required product features recorded?', ['The product backlog', 'The retrospective', 'The showcase', 'The contract'], 0, 'The product backlog.', 'easy'],
    ['The four columns of the work tracker are to do, in progress, in testing and…', ['Done', 'Cancelled', 'Paid', 'Archived'], 0, 'Tasks achieved.', 'easy'],
    ['Why does Agile reduce the risk of large-scale failure?', ['Working pieces are delivered and tested frequently', 'It avoids customers', 'It plans everything up front', 'It skips testing'], 0, 'Continuous delivery and testing.', 'medium'],
    ['After each iteration, completed work is shown to…', ['Users and other stakeholders', 'Only the CEO', 'Competitors', 'Nobody'], 0, 'The showcase.', 'medium'],
    ['In the dairy manual case, when did the designer move to the next chapter?', ['After the current chapter\'s final draft was approved', 'Before any feedback', 'After finishing all chapters at once', 'Never'], 0, 'Chapter-by-chapter approval.', 'hard'],
    ['Agile\'s simplicity principle means…', ['Cutting complexity and unnecessary work', 'Adding features constantly', 'Avoiding all documentation', 'Working without a plan'], 0, 'Simplicity curtails complexity.', 'medium'],
  ]
);
