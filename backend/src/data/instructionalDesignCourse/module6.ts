// Module 6 — Design models I: the big four (book Unit 2 A, B, C, I; pp. 41-55).
import { idModule } from './helpers';

export const module6 = idModule(
  6,
  'Design Models I: The Big Four',
  'How whole courses are planned: ADDIE, SAM, ASSURE and Backward Design, each with the book\'s worked example.',
  [
    {
      id: 'ild-l6-1',
      title: 'ADDIE: analyse, design, develop, implement, evaluate',
      summary: 'The classic five-phase model, worked on teaching theories of motivation.',
      simple:
        'ADDIE is five steps in order: find out what learners need, plan how to teach it, build the materials, run the course, and check whether it worked.',
      minutes: 11,
      learn: [
        'Name and explain the five ADDIE phases',
        'Plan a small course with ADDIE',
        'Know ADDIE\'s strength and its weakness',
      ],
      body: `**ADDIE** is the best-known instructional design model. The book notes it was created at **Florida State University in the 1970s** (originally for the US armed forces). It has five phases. The book works them on a lesson on **theories of motivation**:

| Phase | What it means | The book's example |
|---|---|---|
| **Analyse** | Find learners' needs | The designer finds a learner needs practical examples (cases, success stories) to understand theories of motivation |
| **Design** | Plan need-based strategies | Plan one realistic success story for each theory |
| **Develop** | Build the materials | Write the stories with protagonists who resemble the learners, so learners can relate to them, see them as role models and copy their behaviour |
| **Implement** | Run the plan | The facilitator, using inductive pedagogy, presents the stories first, asks learners to find the critical success factors, then to explore which theory explains each story |
| **Evaluate** | Check effectiveness | Learners design role plays applying the theories, compare the theories, and pick the right theory for a new situation |

### Strength and weakness

- **Strength:** clear, complete, easy to explain to a team or a client.
- **Weakness:** if run strictly in order, problems found in *Evaluate* come too late. Many teams now **evaluate a little in every phase**, which is the idea behind SAM in the next lesson.`,
      diagram: {
        title: 'ADDIE',
        mermaid: `flowchart LR
  A[Analyse] --> D[Design] --> V[Develop] --> I[Implement] --> E[Evaluate]
  E -.->|lessons for next time| A`,
      },
      tryIt: {
        title: 'ADDIE in five lines',
        prompt:
          'For your capstone topic, write one line per ADDIE phase. In the Evaluate line, say exactly what learners will do to show they learned.',
      },
      card: [
        'Analyse, Design, Develop, Implement, Evaluate.',
        'Clear and complete, but late evaluation can be costly.',
        'Evaluate a little in every phase, not only at the end.',
      ],
      quiz: [
        [
          'Writing the success stories with protagonists who resemble the learners happens in which phase?',
          ['Develop', 'Analyse', 'Implement', 'Evaluate'],
          0,
          'Building the instructional materials is the Develop phase.',
        ],
        [
          'Asking learners to design role plays that apply the theories is used to…',
          ['Evaluate the strategy', 'Analyse needs', 'Design the story', 'Gain attention'],
          0,
          'The book lists role plays, comparison and theory selection as evaluation techniques.',
        ],
        [
          'What is the main risk of running ADDIE strictly in sequence?',
          ['Problems are found too late, in the final phase', 'It has too few phases', 'It ignores materials', 'It cannot be explained to a team'],
          0,
          'Late evaluation means late discovery of problems.',
        ],
        [
          'Where does the book say ADDIE was created?',
          ['Florida State University in the 1970s', 'IDEO in 2010', 'Harvard in 1900', 'UNESCO in 2020'],
          0,
          'The book credits Florida State University in the 1970s.',
        ],
      ],
    },
    {
      id: 'ild-l6-2',
      title: 'SAM: the Successive Approximation Model',
      summary: 'Michael Allen\'s fast, repeating cycle of prototype, test, improve.',
      simple:
        'Instead of planning everything and testing at the end, SAM builds a rough version quickly, lets learners try it, fixes what is wrong, and repeats until it works for them.',
      minutes: 10,
      learn: [
        'Describe SAM\'s three components',
        'Compare SAM with ADDIE',
        'Run one quick prototype-test cycle',
      ],
      body: `**Michael Allen's SAM** (the book writes "Success Approximation Model"; the usual name is **Successive Approximation Model**) is **iterative and cyclical**, not linear. You keep modifying the material until it fits the learners.

| Component | What happens |
|---|---|
| **Preparation** | Research the learners: their cognitive level, how they prefer to learn, their socio-cultural background |
| **Iterative design** | Design a prototype, have learners test it, re-engineer it from feedback, repeat until learners are satisfied |
| **Iterative development** | Build the full material; if learners struggle, diagnose the root cause and fix it |

### SAM and ADDIE side by side

| | ADDIE | SAM |
|---|---|---|
| Shape | Line | Loop |
| When learners test it | At the end | From the first rough prototype |
| Cost of a late fix | High | Low |

The idea is the same one you will meet in Design Thinking in Module 14: **prototype early, test with real users, improve**.`,
      example: {
        title: 'Two learners, two fixes',
        text: 'One learner said examples from her community would help more than examples from companies, so the designer added a community example from her own region. Another could not follow a strategy even with an example. Through empathetic conversation the designer found the real cause, difficulty with English, and switched that learner to a role play on conflict management, where he learned by doing.',
      },
      tryIt: {
        title: 'Smallest testable prototype',
        prompt:
          'What is the smallest, roughest version of your capstone lesson you could test with two learners this week? Describe it in three lines.',
      },
      card: [
        'SAM: preparation, iterative design, iterative development.',
        'It is a loop, not a line: prototype, test, improve, repeat.',
        'Problems found early are cheap to fix.',
      ],
      quiz: [
        [
          'What does SAM stand for?',
          ['Successive Approximation Model', 'Simple Analysis Method', 'Structured Assessment Model', 'Self-Assessed Mastery'],
          0,
          'Michael Allen\'s model is the Successive Approximation Model.',
        ],
        [
          'A learner cannot follow a strategy because of difficulty with English. In the book, the designer…',
          ['Switched him to a role play so he could learn by doing', 'Removed him from the course', 'Gave more English text', 'Ignored the feedback'],
          0,
          'The root cause was diagnosed and the method changed to an experiential role play.',
        ],
        [
          'Compared with ADDIE, when do learners first test the material in SAM?',
          ['From the first rough prototype', 'Only after launch', 'Never', 'Only in the final exam'],
          0,
          'SAM tests early prototypes with learners.',
        ],
      ],
    },
    {
      id: 'ild-l6-3',
      title: 'ASSURE: planning with media and technology',
      summary: 'Heinrich, Molenda, Russell and Smaldino\'s six steps, worked on an IMC programme.',
      simple:
        'ASSURE is for planning a session that uses media: know your learners, set clear objectives, choose methods and tools, use them well, make learners take part, then evaluate and improve.',
      minutes: 9,
      learn: [
        'Name the six ASSURE steps',
        'Choose technology and media to fit objectives',
        'Build learner participation into a plan',
      ],
      body: `**ASSURE** (Heinrich, Molenda, Russell and Smaldino, 1999 in the book) is popular with teachers who use media and technology. Each letter is a step. The book's example is a **Management Development Programme on Integrated Marketing Communication**:

| Step | The book's example |
|---|---|
| **A**nalyse learners | Their cognitive level, learning preferences, academic and demographic background |
| **S**et standards and objectives | Only learners who completed "Fundamentals of Advertising and Public Relations" are eligible |
| **S**elect strategy, technology, media and materials | Strategy: theory with cases and examples. Technology: Articulate 360 for authoring, Camtasia for video. Media: the institution's learning platform. Materials: evidence-based cases and success stories |
| **U**tilise technology, media and materials | Use them well, with people who have the skill to use them |
| **R**equire learner participation | Games and simulations keep learners active |
| **E**valuate and revise | Evaluate with the Logical Framework Approach; fill gaps with learner-friendly strategies |

### Why "require participation" matters

ASSURE puts participation **inside** the model as a required step. Technology alone does not create learning; learners have to *do* something with it.`,
      tryIt: {
        title: 'Pick your tools',
        prompt:
          'For your capstone, write the S-step: one strategy, one technology, one medium and one material, and say why each fits your objective.',
      },
      card: [
        'Analyse learners, Set objectives, Select methods/media, Utilise, Require participation, Evaluate & revise.',
        'Choose technology to serve objectives, not the other way round.',
        'Participation is a required step, not an extra.',
      ],
      quiz: [
        [
          'In ASSURE, which step says learners must actively take part?',
          ['Require learner participation', 'Analyse learners', 'Set standards', 'Utilise media'],
          0,
          'The R step builds participation into the plan.',
        ],
        [
          'Choosing Articulate 360 and Camtasia belongs to which step?',
          ['Select strategy, technology, media and materials', 'Evaluate and revise', 'Analyse learners', 'Require participation'],
          0,
          'Selecting technology and media is the second S.',
        ],
        [
          'Making "Fundamentals of Advertising and PR" a requirement for entry is part of…',
          ['Setting standards and objectives', 'Utilising media', 'Evaluating', 'Requiring participation'],
          0,
          'It sets the standard learners must meet.',
        ],
      ],
    },
    {
      id: 'ild-l6-4',
      title: 'Backward Design: start from the result',
      summary: 'Wiggins and McTighe: desired results, then evidence, then activities.',
      simple:
        'Decide first what learners must be able to do at the end. Then decide how you will see that they can do it. Only then plan the lessons and activities that get them there.',
      minutes: 10,
      learn: [
        'State the three stages of Backward Design',
        'Write assessment evidence before activities',
        'Apply the eight steps to a topic',
      ],
      body: `Most teachers plan **forward**: pick the content, plan the lessons, write a test at the end. **Grant Wiggins and Jay McTighe** turned this around.

### Three stages

1. **Identify the desired result:** what learners must be able to do, and that is practically feasible.
2. **Determine the evidence:** the assessment result that will prove they can do it.
3. **Design the activities** that lead learners to that result.

### The book's eight steps (it says "ten"; eight are listed)

1. Analyse standards or benchmarks learners must reach
2. Develop the assessment task
3. Develop a scoring guide (rubric)
4. Design the curriculum
5. Plan instructional strategies
6. Deliver instruction
7. Administer the assessment
8. Evaluate the whole process

### Worked on Performance Management

The designer studies benchmarks in performance management and sets one learners can feasibly reach; builds valid assessment tools and a rubric; develops the curriculum; plans strategies (goal-oriented instructions, scaffolding, positive reinforcement, behavioural modelling, small chunks); delivers interactive instruction that recalls prior knowledge, with practical examples; assesses; then evaluates the whole process and fills gaps.

> **Steps 2 and 3 come before step 4.** You write the test and the rubric *before* the curriculum. That single habit makes most courses better.`,
      diagram: {
        title: 'Planning backwards',
        mermaid: `flowchart RL
  R[1 Desired result] --> E[2 Evidence: assessment and rubric]
  E --> A[3 Activities and lessons]`,
      },
      tryIt: {
        title: 'Evidence first',
        prompt:
          'Write your capstone\'s desired result in one sentence starting "By the end, learners can…". Then write the task that will prove it, before you think about any activity.',
      },
      card: [
        'Result → evidence → activities.',
        'Write the assessment and rubric before the curriculum.',
        'Activities exist only to reach the result.',
      ],
      quiz: [
        [
          'In Backward Design, what do you decide immediately after the desired result?',
          ['The evidence (assessment) that proves it', 'The activities', 'The textbook', 'The timetable'],
          0,
          'Stage 2 is determining the assessment evidence.',
        ],
        [
          'Which comes earlier in the book\'s steps: developing the scoring guide or designing the curriculum?',
          ['Developing the scoring guide', 'Designing the curriculum', 'They happen together', 'Neither is needed'],
          0,
          'The rubric (step 3) comes before the curriculum (step 4).',
        ],
        [
          'Backward Design was developed by…',
          ['Grant Wiggins and Jay McTighe', 'Michael Allen', 'Dick and Carey', 'Robert Gagné'],
          0,
          'Wiggins and McTighe developed Understanding by Design (Backward Design).',
        ],
      ],
    },
  ],
  [
    ['The "I" in ADDIE stands for…', ['Implement', 'Inspect', 'Investigate', 'Invent'], 0, 'Analyse, Design, Develop, Implement, Evaluate.', 'easy'],
    ['SAM is best described as…', ['An iterative, cyclical model', 'A strictly linear model', 'An exam format', 'A video tool'], 0, 'SAM loops through prototype, test and improve.', 'easy'],
    ['ASSURE\'s final step is…', ['Evaluate and revise', 'Analyse learners', 'Select media', 'Utilise materials'], 0, 'E: Evaluate and revise.', 'easy'],
    ['Backward Design starts with…', ['The desired result', 'The activities', 'The textbook', 'The final grade sheet'], 0, 'Stage 1 is the desired result.', 'easy'],
    ['Finding that a learner needs practical examples to grasp motivation theories is which ADDIE phase?', ['Analyse', 'Develop', 'Implement', 'Evaluate'], 0, 'Identifying needs is Analyse.', 'medium'],
    ['Adding a community example after a learner\'s feedback on a prototype is typical of…', ['SAM', 'Backward Design only', 'A final exam', 'Linear sequencing'], 0, 'Iterative re-engineering from learner feedback is SAM.', 'medium'],
    ['Games and simulations used to keep learners active belong to which ASSURE step?', ['Require learner participation', 'Set objectives', 'Analyse learners', 'Evaluate'], 0, 'The R step.', 'medium'],
    ['Writing the rubric before designing the curriculum is a habit of…', ['Backward Design', 'ADDIE in strict order', 'Skimming', 'ARCS'], 0, 'Evidence comes before activities.', 'medium'],
    ['Why do many teams now evaluate a little in every ADDIE phase?', ['Problems found only at the end are costly to fix', 'ADDIE forbids evaluation', 'It shortens the course', 'Learners request it'], 0, 'Late discovery is expensive.', 'hard'],
    ['A team wants to test a rough version with learners in week one. Which model fits best?', ['SAM', 'Strictly linear ADDIE', 'Dick and Carey only', 'No model'], 0, 'SAM tests early prototypes.', 'hard'],
  ]
);
