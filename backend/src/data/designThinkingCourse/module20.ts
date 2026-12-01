// Module 20 — Design Thinking and Agile in change management (book Unit 20, pp. 166-168).
import { dtModule } from './helpers';

export const module20 = dtModule(
  20,
  'Leading Change with Design Thinking and Agile',
  'What change management is, how Design Thinking makes change human-centred, and how Agile makes it step-by-step — bringing the whole course together.',
  [
    {
      id: 'dt-l20-1',
      title: 'What change management is',
      summary: 'Adapting to, controlling and effecting change — proactively.',
      simple:
        'Change management means helping an organisation and its people move from the old way to a new way, in a planned and caring way, instead of letting change happen by accident.',
      minutes: 7,
      learn: ['Define change management (PMI)', 'Name its three aspects'],
      body: `The **Project Management Institute (PMI)** describes change management as an **organised, systematic application of the knowledge, tools and resources of change**, giving organisations a key process to achieve their business goals.

It deals with change at two levels — the **organisation** and the **individual** — and has three aspects:
1. **Adapting** to change,
2. **Controlling** change,
3. **Effecting** (bringing about) change.

At the core of all three is a **proactive** approach.`,
      card: [
        'PMI: an organised, systematic application of the knowledge, tools and resources of change.',
        'Two levels: organisation and individual.',
        'Three aspects: adapting, controlling, effecting — all proactive.',
      ],
      quiz: [
        [
          'Which is NOT one of the three aspects of change management in the book?',
          ['Ignoring change', 'Adapting to change', 'Controlling change', 'Effecting change'],
          0,
          'The three aspects are adapting, controlling and effecting.',
        ],
        [
          'What lies at the core of all three aspects?',
          ['A proactive approach', 'A large budget', 'New software', 'Strict punishment'],
          0,
          'A proactive approach to dealing with change.',
        ],
      ],
    },
    {
      id: 'dt-l20-2',
      title: 'Design Thinking makes change human-centred',
      summary: 'Empathise, define, prototype the change plan, get willing agreement, build capacity, solve problems.',
      simple:
        'Before changing anything, understand everyone it affects. Show people a draft of the change plan and explain it. Only start when they are willing, train them for it, and help quickly when problems come up.',
      minutes: 9,
      learn: ['Apply the Design Thinking process to an organisational change'],
      body: `Design Thinking applies the same process you learned for products to **organisational change**:

1. **Empathise:** intensive empathy-driven research **inside** the organisation and across its **extended network**, to find the nexus of organisational and socio-economic problems that make change necessary.
2. **Define:** a **consolidated problem statement** on which the change interventions are designed.
3. **Ideate with empathy for everyone:** design interventions that **empower employees and stakeholders** and move the organisation toward its goal.
4. **Prototype the change:** at every phase, create a **prototype or blueprint of the change plan** and present it to employees, explaining its details and expected outcome.
5. **Get willing agreement:** turn the blueprint into action plans **only when employees are willing** to implement it.
6. **Build capacity:** after their approval, provide **need-based capacity building** so employees can contribute.
7. **Solve problems as they arise:** during implementation, find the **root cause** of employees' problems and develop strategies to resolve them.`,
      diagram: {
        title: 'Human-centred change',
        mermaid: `flowchart LR
  E[Empathise] --> D[Define the problem] --> I[Design interventions] --> P[Prototype the change plan]
  P --> W{Employees willing?}
  W -- No --> I
  W -- Yes --> C[Capacity building] --> Im[Implement] --> S[Solve problems at root]`,
      },
      tryIt: {
        title: 'Prototype a change',
        prompt: 'Your office wants to move all paper forms to an app. Write a one-paragraph "prototype" of the change plan you would show staff, and three questions you would ask to check their willingness.',
      },
      card: [
        'Empathise across the organisation and its network.',
        'Prototype the change plan and explain it before acting.',
        'Proceed only with employees\' willingness; then build their capacity.',
        'Solve implementation problems at their root.',
      ],
      quiz: [
        [
          'When is the change blueprint turned into action plans?',
          ['Only when employees are willing to implement it', 'Immediately after the board meeting', 'After a year', 'Never'],
          0,
          'Willingness of employees comes first.',
        ],
        [
          'What do Design Thinkers do with the change plan at every phase?',
          ['Create a prototype and present it to employees', 'Keep it secret', 'Send it only to managers', 'Outsource it'],
          0,
          'The prototype explains details and expected outcomes.',
        ],
      ],
    },
    {
      id: 'dt-l20-3',
      title: 'Agile makes change step by step — and the course in one picture',
      summary: 'Iterations, approval at each step, servant leadership — and how every module fits together.',
      simple:
        'Agile change happens in small steps. After each step everyone reviews it and agrees before the next one. Leaders serve and support the team. Together, Design Thinking (care for people) and Agile (small, tested steps) make change succeed.',
      minutes: 10,
      learn: ['Explain Agile change management practices', 'Connect the whole course: Design Thinking + Agile'],
      body: `### Agile change management
- **Face-to-face interaction** with management and all employees while diagnosing what requires change.
- **Close collaboration** with the client organisation to build change strategies.
- **Situational flexibility** — interventions adapt to what each situation needs; **no rigid adherence** to a fixed plan.
- **Iterations:** the change is split into small steps; after each, **all stakeholders review** the outcome, and the next step starts only after their **approval**.
- **Openness, trust and continual support** within the change team.
- Focus on **functional excellence** and building the team's **competency**.
- **Servant leadership:** under it, team members continually appraise their performance, find gaps and adjust.
- The change team is **dedicated to the mission, cross-functional, empowered and committed**.
- The process is kept **simple, streamlined and outcome-oriented**.
- Efforts of everyone are **synchronised** for need-based, fair and beneficial change — supporting **organisational development and employee empowerment**, with **inclusion and belonging** for a diverse workforce.

### The whole course in one picture
- **Design Thinking** (Modules 1–17) makes sure you solve the **right problem for the right people**: empathise, define, ideate, prototype, test and re-engineer — in products, brands, society, training, HR and strategy.
- **Agile and Scrum** (Modules 18–19) make sure you **deliver it well**: small iterations, frequent feedback, self-organised teams.
- **Change management** (this module) uses **both** to help organisations move forward **with** their people, not against them.`,
      diagram: {
        title: 'Design Thinking + Agile',
        mermaid: `flowchart LR
  DT["Design Thinking<br/>right problem, right people"] --> Sol((Solutions people<br/>want and use))
  AG["Agile / Scrum<br/>small steps, fast feedback"] --> Sol
  Sol --> CM[Successful change]`,
      },
      tryIt: {
        title: 'Your capstone',
        prompt: 'Choose one real problem around you. Write: a POV (user, need, insight); two ideas from SCAMPER or Six Hats; a low-fidelity prototype description; three test questions; and a two-iteration Agile plan to build it. This is the whole course on one page.',
      },
      card: [
        'Agile change: iterations, stakeholder approval at each step, flexibility.',
        'Servant leadership, openness, trust, competency building.',
        'Design Thinking finds the right problem; Agile delivers it in small steps.',
        'Together they make change inclusive and successful.',
      ],
      quiz: [
        [
          'In Agile change management, when does the next iteration begin?',
          ['After all concerned stakeholders approve the previous one', 'Immediately, without review', 'After a year', 'When the budget is spent'],
          0,
          'Approval of stakeholders comes after each iteration.',
        ],
        [
          'What style of leadership does the Agile change expert use?',
          ['Servant leadership', 'Autocratic leadership', 'No leadership', 'Absentee leadership'],
          0,
          'The book describes servant leadership.',
        ],
        [
          'What is the best summary of how Design Thinking and Agile work together?',
          ['Design Thinking finds the right problem; Agile delivers the solution in small, tested steps', 'They are the same thing', 'Agile replaces empathy', 'Design Thinking avoids testing'],
          0,
          'Design Thinking for the right problem, Agile for iterative delivery.',
        ],
      ],
    },
  ],
  [
    ['Who defined change management as a systematic application of the knowledge, tools and resources of change?', ['Project Management Institute (PMI)', 'IDEO', 'FSSAI', 'Scrum Alliance'], 0, 'PMI.', 'easy'],
    ['Design Thinkers start organisational change with…', ['Empathy-driven research', 'Layoffs', 'New logos', 'Software purchases'], 0, 'Empathy first.', 'easy'],
    ['Why present a prototype of the change plan to employees?', ['To explain its details and expected outcome', 'To impress investors', 'To skip training', 'To avoid feedback'], 0, 'Explaining intricacies and outcomes.', 'medium'],
    ['After employees approve the change, Design Thinkers arrange…', ['Need-based capacity building', 'Salary cuts', 'Transfers', 'Nothing'], 0, 'Capacity building empowers them.', 'medium'],
    ['Agile change experts avoid…', ['Rigid adherence to a structured plan', 'Face-to-face talk', 'Collaboration', 'Reviews'], 0, 'They stay flexible.', 'easy'],
    ['The Agile change team should be dedicated, cross-functional, empowered and…', ['Committed to the goal', 'Very large', 'Isolated', 'Temporary only'], 0, 'Committed to achieve the goal.', 'medium'],
    ['Agile change experts make the process…', ['Simple, streamlined and outcome-oriented', 'Long and complex', 'Secret', 'Paper-heavy'], 0, 'They eliminate complexity.', 'easy'],
    ['Which feeling should a beneficial change create in each employee?', ['Belonging', 'Fear', 'Confusion', 'Isolation'], 0, 'Inclusion and belongingness.', 'medium'],
    ['What do Design Thinkers do if employees face problems during implementation?', ['Find the root cause and build strategies to solve it', 'Ignore them', 'Blame employees', 'Stop the change'], 0, 'Root-cause problem-solving.', 'medium'],
    ['Which combination best describes this whole course?', ['Empathy-led problem finding plus iterative, agile delivery', 'Advertising plus pricing', 'Accounting plus law', 'Hardware plus software'], 0, 'Design Thinking plus Agile.', 'hard'],
  ]
);
