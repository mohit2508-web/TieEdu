// Module 14 — Design Thinking as the base of LXD, and the capstone (book Unit 8, pp. 136-152; capstone added).
import { idModule } from './helpers';

export const module14 = idModule(
  14,
  'Design Thinking and Your Capstone',
  'Design Thinking as the foundation of LXD, its tools, and the capstone: design one complete 60-minute learning experience.',
  [
    {
      id: 'ild-l14-1',
      title: 'Design Thinking: principles and six phases',
      summary: 'Why Design Thinking is the foundation of LXD, and how its process works.',
      simple:
        'Design Thinking solves problems by starting with the people who have them. Its six phases are: empathise, define the problem, generate ideas, build a prototype, test it, and improve it. The phases can loop back and overlap.',
      minutes: 11,
      learn: [
        'State Tim Brown\'s definition of Design Thinking',
        'Name its principles and its six phases',
        'Explain why it is the foundation of LXD',
      ],
      body: `**Tim Brown** (IDEO): Design Thinking is a human-centred approach that integrates **the needs of people, the possibilities of technology and the requirements for business success**.

### Principles

- **User-centricity:** the end user is at the core.
- **Collaboration:** co-create with experts and users.
- **Ideation:** original ideas from the user's perspective (out-of-the-box thinking; the book's "Box Thinking" is a typo).
- **Experimentation and reiteration:** prototypes tested and re-engineered until users are satisfied.
- **Agile approach:** corrections before large-scale production.
- **Divergent and convergent thinking:** open up to many problems and ideas, then narrow to one problem statement and the best integrated idea.

### Six phases

1. **Empathise:** active listening, immersion, trust, tools (persona, journey map, empathy map), unbiased research.
2. **Define:** a human-centred, specific, logical problem statement with gap analysis (existing vs desired status).
3. **Ideate:** brainstorming, SCAMPER, quality circles, mind mapping, Six Thinking Hats; then elimination or synthesis.
4. **Prototype:** low-fidelity (sketches) or high-fidelity (working samples).
5. **Test:** preferences, cultural fit, user-friendliness, function, usability.
6. **Re-engineer:** build in users' suggestions.

The phases are **not airtight**: teams loop back, and adjacent phases can run together.

### Why it is LXD's foundation

LXD *is* Design Thinking applied to learning: the learner is the user; empathy maps and personas are the empathise phase; prototypes and learner testing are SAM; re-engineering is LXD's agility.`,
      diagram: {
        title: 'Six phases, with loops',
        mermaid: `flowchart LR
  E[Empathise] --> D[Define] --> I[Ideate] --> P[Prototype] --> T[Test] --> R[Re-engineer]
  T -.-> D
  R -.-> P`,
      },
      tryIt: {
        title: 'One-line problem statement',
        prompt:
          'Write your capstone\'s problem statement: who the learners are, what they cannot yet do, why, and the gap between their existing and desired status.',
      },
      card: [
        'People, technology, business: Tim Brown\'s three elements.',
        'Empathise, define, ideate, prototype, test, re-engineer.',
        'Phases loop and overlap.',
        'LXD is Design Thinking applied to learners.',
      ],
      quiz: [
        [
          'A problem statement with "gap analysis" compares…',
          ['The existing status and the desired status of the beneficiaries', 'Two prices', 'Two teachers', 'Two exam dates'],
          0,
          'Gap analysis shows existing vs desired status.',
        ],
        [
          'Sketches of a prospective product are…',
          ['Low-fidelity prototypes', 'High-fidelity prototypes', 'Final products', 'Problem statements'],
          0,
          'Low-fidelity prototypes are visual representations, not interactive.',
        ],
        [
          'Why is Design Thinking called the foundation of LXD?',
          ['LXD applies Design Thinking to learners as users', 'It is older', 'It is cheaper', 'It replaces teaching'],
          0,
          'Empathy, prototypes, testing and re-engineering all carry over.',
        ],
        [
          'Are the six phases strictly sequential?',
          ['No: teams loop back and adjacent phases can run together', 'Yes, always', 'Only the first two', 'Only for products'],
          0,
          'The book stresses there is no airtight compartmentalisation.',
        ],
      ],
    },
    {
      id: 'ild-l14-2',
      title: 'Nine Design Thinking tools',
      summary: 'Visualisation, experience map, mind map, brainstorming, scenario map, affinity, Venn, storyboard, feedback framework.',
      simple:
        'Design Thinkers use nine tools: picture it, map the user\'s journey, branch out ideas, brainstorm, map a scenario step by step, group similar ideas, find what ideas share and how they differ, tell the user\'s story in pictures, and organise feedback into actions.',
      minutes: 11,
      learn: [
        'Name the nine tools',
        'Pick a tool for each phase of your capstone',
      ],
      body: `| Tool | What it does | Book example |
|---|---|---|
| **Visualisation** | Conceptualise images to generate ideas, see impact and imagine the future | Picture users living free of the problem |
| **Experience (journey) mapping** | Capture feelings and actions across stages: awareness, consideration, decision, retention, loyalty | A customer's journey with a product |
| **Mind mapping** | Branch ideas from a central idea; also shows bottlenecks and solutions | Creative and analytical at once |
| **Brainstorming** | Democratic, divergent idea generation | The whole team floats ideas freely |
| **Scenario map** | Actor, motivation, intention, action, resolution | Senior citizens using a fibre laxative: hard-to-find strip → bright jar; hard to open → easy lid; bland → flavours; slow to dissolve → finer powder |
| **Affinity diagram** | Group similar ideas into categories | Sorting a team's ideas |
| **Venn diagram** | Converge what ideas share; keep what is unique | Apple juice + cinnamon in all seven ideas → seven product extensions (lime, vinegar, carrot-beetroot, orange rind, honey, clove, soda) |
| **Storyboard** | A visual story of the user's life from ethnographic research | Needs, feelings and problems in sequence |
| **Feedback framework and action plan** | Sort feedback: prototype works → commercialise; ambiguity → make it friendlier; idea fine but prototype weak → fix the factor; idea weak → change the idea | Turns feedback into decisions |`,
      tryIt: {
        title: 'Tools for your capstone',
        prompt:
          'Choose one tool for empathise, one for ideate and one for test in your capstone. Write one line on how you will use each.',
      },
      card: [
        'Visualisation, journey map, mind map, brainstorming, scenario map.',
        'Affinity diagram, Venn diagram, storyboard, feedback framework.',
        'Match the tool to the phase.',
      ],
      quiz: [
        [
          'Actor, motivation, intention, action and resolution are the parts of a…',
          ['Scenario map', 'Venn diagram', 'Storyboard', 'Affinity diagram'],
          0,
          'These are the components of a scenario map.',
        ],
        [
          'Finding that all seven ideas share apple juice and cinnamon, then launching seven extensions, uses a…',
          ['Venn diagram', 'Journey map', 'Brainstorm', 'Scenario map'],
          0,
          'The Venn diagram converges shared factors and keeps unique ones.',
        ],
        [
          'Feedback says the idea is fine but the prototype has an adverse factor. The framework says…',
          ['Find and remove that factor from the prototype', 'Change the whole idea', 'Launch it as is', 'Stop the project'],
          0,
          'The idea stays; the problem in the prototype is fixed.',
        ],
      ],
    },
    {
      id: 'ild-l14-3',
      title: 'Capstone, part 1: learner, objectives, model',
      summary: 'Bring together your persona, objectives at the right level, and your chosen design model.',
      simple:
        'Now you build your own 60-minute learning experience. In part 1 you write who it is for, exactly what they will be able to do, and which design model you will follow.',
      minutes: 15,
      learn: [
        'Write a complete persona and problem statement',
        'Write three aligned objectives',
        'Choose and justify a design model',
      ],
      body: `Collect your "Try it yourself" answers from the whole course. You will turn them into one plan.

### Part 1 has four sections

**1. The learner (Modules 8–9)**
- Your persona (all fields), based on at least one real conversation.
- Two lines from an empathy map: one tension between says/thinks/does/feels.

**2. The problem statement (Module 14, lesson 1)**
- Who, what they cannot yet do, why, and the gap between existing and desired status.

**3. Objectives (Modules 6 and 11)**
- Three objectives: one at **apply**, one at **analyse or evaluate**, and one more of your choice.
- Each with a clear verb and a criterion ("…a storyboard that includes all five stages").

**4. Design model (Modules 6–7)**
- Name the model (ADDIE, SAM, ASSURE, Backward Design or another).
- Two sentences on why it fits *this* learner and *this* situation.

> **Keep it to one page.** A design you cannot explain on one page is not yet clear.`,
      tryIt: {
        title: 'Write part 1',
        prompt:
          'Write the four sections of part 1 on one page. Read it aloud: could a colleague run your session from it?',
      },
      card: [
        'Persona and empathy tension.',
        'Problem statement with a gap.',
        'Three aligned objectives with criteria.',
        'A model chosen for this learner and situation.',
      ],
      quiz: [
        [
          'Which objectives should part 1 include?',
          ['One at apply, one at analyse or evaluate, and one more', 'Only remember-level objectives', 'No objectives', 'Ten objectives at create'],
          0,
          'The capstone requires a spread that includes higher levels.',
        ],
        [
          'Why should the capstone plan fit on one page?',
          ['A design you cannot explain on one page is not yet clear', 'Paper is expensive', 'Longer plans are not allowed by law', 'It must be printed'],
          0,
          'Brevity tests clarity.',
        ],
      ],
    },
    {
      id: 'ild-l14-4',
      title: 'Capstone, part 2: activities, assessment, evaluation and your rubric',
      summary: 'Plan the 60 minutes, align the assessment, plan Kirkpatrick, and check yourself against the rubric.',
      simple:
        'In part 2 you plan what happens minute by minute, how learners will show what they learned, how you will know if the session worked later on, and you score your own plan with the rubric.',
      minutes: 15,
      learn: [
        'Plan a 60-minute session that completes Kolb\'s cycle',
        'Align assessment with objectives',
        'Self-assess a design with a rubric',
      ],
      body: `### Part 2 has four sections

**5. The 60 minutes (Modules 2–5, 10)**
A timed plan. Check it:
- It opens with a hook (Gagné 1) and links to what learners know (Ausubel).
- At least one inductive activity completes Kolb's cycle: experience → reflection → concept → application.
- No slide breaks Mayer's redundancy rule.
- Groups, time and space are stated (Gerlach & Ely).

**6. Assessment (Modules 6, 11)**
For each objective: the task and its criterion, at the **same Bloom level**.

**7. Evaluation (Module 7)**
One measure for each Kirkpatrick level, and four ORID questions for the debrief.

**8. Reflection (Module 12)**
Three metacognitive prompts learners will answer at the end.

### Self-check rubric (score 0, 1 or 2)

| Criterion | 2 = strong |
|---|---|
| Learner insight | Persona and tension come from a real conversation |
| Alignment | Every objective has a matching assessment at the same level |
| Inductive design | At least one activity completes Kolb's cycle |
| Load and media | Bite-sized parts; Mayer's principles respected |
| Evaluation | All four Kirkpatrick levels planned, beyond reaction |
| Metacognition | Learners reflect on how they learned |
| Clarity | A colleague could run it from your plan |

**12–14:** ready to run. **8–11:** strengthen the lowest rows. **Below 8:** revisit those modules, then revise.

> Run it with real learners if you can, then re-engineer it from their feedback. That is the whole course in one loop.`,
      tryIt: {
        title: 'Score yourself',
        prompt:
          'Complete part 2, then score your whole capstone with the rubric. Write the one change that would raise your lowest score.',
      },
      card: [
        'Timed plan with a hook, a link to prior knowledge and a full Kolb cycle.',
        'Assessment at the same level as each objective.',
        'All four Kirkpatrick levels and an ORID debrief.',
        'Metacognitive reflection at the end.',
        'Score, revise, run, re-engineer.',
      ],
      quiz: [
        [
          'Which rubric row checks that every objective has a matching assessment at the same level?',
          ['Alignment', 'Clarity', 'Learner insight', 'Load and media'],
          0,
          'Alignment is objective-assessment match.',
        ],
        [
          'What should the session\'s inductive activity complete?',
          ['Kolb\'s cycle: experience, reflection, concept, application', 'Only the experience stage', 'A lecture', 'A multiple-choice test'],
          0,
          'A full Kolb cycle turns activity into learning.',
        ],
        [
          'A capstone scores 9 out of 14. What should the designer do?',
          ['Strengthen the lowest-scoring rows', 'Run it unchanged', 'Start a new topic', 'Remove the assessment'],
          0,
          '8–11 means strengthen the weakest rows.',
        ],
      ],
    },
  ],
  [
    ['Tim Brown\'s three elements are people, technology and…', ['Business success', 'Exams', 'Fonts', 'Weather'], 0, 'Needs of people, possibilities of technology, requirements for business success.', 'easy'],
    ['The first phase of Design Thinking is…', ['Empathise', 'Test', 'Prototype', 'Re-engineer'], 0, 'Empathy comes first.', 'easy'],
    ['A storyboard is…', ['A visual story of activities in sequence', 'A rubric', 'An exam', 'A budget'], 0, 'A graphical representation in sequence.', 'easy'],
    ['High-fidelity prototypes are…', ['Working samples users can interact with', 'Rough sketches', 'Problem statements', 'Mind maps'], 0, 'They concentrate on core functionality.', 'easy'],
    ['Grouping a team\'s similar ideas into categories uses…', ['An affinity diagram', 'A scenario map', 'A storyboard', 'A journey map'], 0, 'Affinity diagrams group similar ideas.', 'medium'],
    ['Making the laxative jar brightly coloured so seniors can find it came from…', ['A scenario map of adverse user experience', 'A Venn diagram', 'Kirkpatrick level 4', 'A KWL chart'], 0, 'The scenario map revealed the adverse experience.', 'medium'],
    ['In the capstone, which tool checks objective-assessment alignment?', ['The self-check rubric\'s alignment row', 'A journey map', 'A storyboard', 'Brainstorming'], 0, 'The rubric\'s alignment criterion.', 'medium'],
    ['Narrowing many ideas to one integrated, cost-effective idea is…', ['Convergent thinking', 'Divergent thinking', 'Empathy', 'Visualisation'], 0, 'Convergent thinking selects and synthesises.', 'medium'],
    ['Why does the capstone ask you to run the plan and re-engineer it from feedback?', ['It applies the prototype-test-improve loop the whole course teaches', 'To lengthen the course', 'Feedback is optional', 'To skip evaluation'], 0, 'The course ends in the same loop it teaches.', 'hard'],
    ['Feedback shows the idea itself does not solve the users\' problem. What does the feedback framework advise?', ['Revisit the gap between the idea and the problem statement and modify the idea', 'Polish the prototype\'s colours', 'Launch anyway', 'Stop listening to users'], 0, 'If the idea is wrong, change the idea.', 'hard'],
  ]
);
