// Module 10 — Inductive pedagogy and experiential learning (book Unit 4, pp. 83-95).
import { idModule } from './helpers';

export const module10 = idModule(
  10,
  'Inductive Pedagogy and Experiential Learning',
  'Experience first, theory after: inductive teaching, the STAR Legacy cycle, Kolb\'s cycle, and Design Thinking and force-field analysis as inductive methods.',
  [
    {
      id: 'ild-l10-1',
      title: 'Inductive teaching: experience first, theory after',
      summary: 'What inductive pedagogy is and how it differs from deductive teaching.',
      simple:
        'In inductive teaching, learners first do something real: a case, a problem, a field visit. They think about what happened and form their own ideas. Only then does the teacher connect those ideas to the theory.',
      minutes: 9,
      learn: [
        'Define inductive pedagogy',
        'Contrast it with deductive pedagogy',
        'List typical inductive activities',
      ],
      body: `The book calls **inductive pedagogy** the prime input of LXD, and **experiential learning** its desired outcome.

In inductive pedagogy, learners **discover** principles and concepts on their own through exploration, observation, analysis, evaluation and experience, rather than being handed the theory. As **Michael Prince and Richard Felder** put it, the facilitator exposes students to real-life situations and moderately challenging practical activities.

Typical inductive activities:
- analysis of cases;
- situation analysis, problem identification and relief for the people affected;
- diagnosing and fixing problems in an organisation;
- evaluating development projects in the field.

### The flow

Learners face a challenging situation → get concrete experience → reflect and analyse → form new ideas → share them → the facilitator links those ideas to the theory in the syllabus.

| | Inductive | Deductive |
|---|---|---|
| Starts with | Practical experience | Theory |
| Then | Reflection and concept-building | Examples |
| Learner's role | Discoverer | Receiver |`,
      tryIt: {
        title: 'Theory last',
        prompt:
          'Pick a concept you teach. Design a ten-minute activity that lets learners arrive at it before you name it. Write what you will ask after the activity.',
      },
      card: [
        'Inductive: experience → reflection → concept → theory.',
        'Deductive: theory → examples.',
        'Inductive pedagogy is the input; experiential learning is the outcome.',
      ],
      quiz: [
        [
          'In inductive pedagogy, when does the facilitator link learners\' ideas to the syllabus theory?',
          ['After learners have experienced, reflected and formed ideas', 'Before any activity', 'Never', 'Only in the exam'],
          0,
          'Practical experience precedes theoretical discussion.',
        ],
        [
          'Which pair does the book name as input and outcome of LXD?',
          ['Inductive pedagogy and experiential learning', 'Lectures and exams', 'Videos and quizzes', 'Rote learning and recall'],
          0,
          'Inductive pedagogy is the input; experiential learning is the outcome.',
        ],
      ],
    },
    {
      id: 'ild-l10-2',
      title: 'The STAR Legacy cycle',
      summary: 'Vanderbilt\'s five-step inductive learning cycle.',
      simple:
        'The STAR Legacy cycle gives learners a challenge, asks for their first thoughts, offers expert views and resources, lets them test what they know, and ends with a wrap-up where they show they have met the challenge.',
      minutes: 9,
      learn: [
        'List the five steps of the STAR Legacy cycle',
        'Build a module around one challenge',
      ],
      body: `Prince and Felder cite the **STAR Legacy Module**, developed at Vanderbilt University's Learning Technology Center, as a clear example of inductive teaching:

1. **Challenge:** a problem, scenario, case, news event or common misconception that creates a *need to know*.
2. **Initial thoughts:** learners reflect on what they already know and generate ideas.
3. **Perspectives and resources:** experts' views on different sides of the challenge (without the solution), plus lectures, readings, videos, simulations, problems and links.
4. **Assessment activities:** learners apply what they know and find what they still need: self-assessment, discussion, homework, essays, quizzes. Steps 3 and 4 usually repeat.
5. **Wrap-up:** an expert presents a model solution, or learners present a report or take a test showing mastery.

Depending on the challenge, this becomes inquiry-based, project-based or problem-based learning.`,
      diagram: {
        title: 'STAR Legacy',
        mermaid: `flowchart LR
  C[Challenge] --> T[Initial thoughts] --> P[Perspectives and resources]
  P --> A[Assessment activities]
  A -->|repeat| P
  A --> W[Wrap-up]`,
      },
      tryIt: {
        title: 'Write the challenge',
        prompt:
          'Write a STAR challenge for your capstone: a scenario or misconception that makes learners want to know the topic.',
      },
      card: [
        'Challenge, initial thoughts, perspectives and resources, assessment, wrap-up.',
        'Perspectives give views, not the answer.',
        'Steps 3 and 4 repeat until the challenge is met.',
      ],
      quiz: [
        [
          'In STAR Legacy, "perspectives" are…',
          ['Experts\' views on the challenge without giving the solution', 'The final answers', 'Exam marks', 'Attendance records'],
          0,
          'Perspectives offer insights without providing a direct solution.',
        ],
        [
          'Which steps usually repeat?',
          ['Perspectives and resources, and assessment activities', 'Challenge and wrap-up', 'Only the wrap-up', 'None'],
          0,
          'The book notes multiple iterations between steps 3 and 4.',
        ],
      ],
    },
    {
      id: 'ild-l10-3',
      title: 'Kolb\'s experiential learning cycle',
      summary: 'Concrete experience, reflective observation, abstract conceptualisation, active experimentation.',
      simple:
        'Kolb says we learn in a circle: we do something, we think about what happened, we form an idea from it, and we try that idea out, which gives us a new experience, and the circle starts again.',
      minutes: 11,
      learn: [
        'Name the four stages of Kolb\'s cycle',
        'Design a session that completes the whole cycle',
        'Understand what research says about Kolb\'s "styles"',
      ],
      body: `**David Kolb's Experiential Learning Theory** says knowledge is created through the **transformation of experience**. The book's example is a **strategic management game**:

| Stage | Meaning | In the game |
|---|---|---|
| **Concrete Experience (CE)** | A tangible new activity | Learners play the game and gain experience of managerial strategy |
| **Reflective Observation (RO)** | Thinking about what happened | They reflect on the game and their experience, and analyse it |
| **Abstract Conceptualisation (AC)** | Forming concepts from reflection | They join their reflections with what they know; a new strategy concept forms |
| **Active Experimentation (AE)** | Trying the concept in practice | They apply it to a real problem of absenteeism and low morale, which gives a new concrete experience |

### Kolb's four learning styles

From the combinations: **Diverging** (CE + RO), **Assimilating** (AC + RO), **Converging** (AC + AE), **Accommodating** (CE + AE).

> **Evidence note.** The **cycle** is a useful design tool: a session that has experience, reflection, concept and application is stronger than one that stops at experience. The **styles**, though, have weak research support, like other learning-style labels. Use them to talk about different strengths, not to sort learners into fixed boxes.

### Success and failure both teach

If learners reach the outcome, they experience success, which starts one new cycle. If not, they experience failure, which starts a different cycle of analysing why.`,
      diagram: {
        title: 'Kolb\'s cycle',
        mermaid: `flowchart LR
  CE[Concrete experience] --> RO[Reflective observation]
  RO --> AC[Abstract conceptualisation]
  AC --> AE[Active experimentation]
  AE --> CE`,
      },
      tryIt: {
        title: 'Close the circle',
        prompt:
          'Take an activity you already run. Add the missing stages so it completes all four. What reflection question and what application task will you add?',
      },
      mistakes: [
        { mistake: 'Running a fun activity and stopping there.', fix: 'Without reflection, concept and application, the experience does not become learning.' },
      ],
      card: [
        'CE → RO → AC → AE → new CE.',
        'Use the whole cycle in every experiential session.',
        'Kolb\'s styles: useful talk, weak evidence; don\'t box learners.',
      ],
      quiz: [
        [
          'Applying a new strategy to a real problem of absenteeism is which stage?',
          ['Active experimentation', 'Reflective observation', 'Concrete experience', 'Abstract conceptualisation'],
          0,
          'Testing the concept in practice is active experimentation.',
        ],
        [
          'Which stage comes straight after reflective observation?',
          ['Abstract conceptualisation', 'Concrete experience', 'Active experimentation', 'Assessment'],
          0,
          'Reflection leads to forming concepts.',
        ],
        [
          'The "converging" style combines…',
          ['Abstract conceptualisation and active experimentation', 'Concrete experience and reflective observation', 'Reflection and conceptualisation', 'Experience and experimentation'],
          0,
          'Converging is AC + AE.',
        ],
        [
          'What does the evidence note advise about Kolb\'s learning styles?',
          ['Use the cycle in design, but do not sort learners into fixed style boxes', 'Test every learner and teach only their style', 'Ignore the cycle', 'Styles are proven to double results'],
          0,
          'The cycle is useful; the style labels have weak support.',
        ],
      ],
    },
    {
      id: 'ild-l10-4',
      title: 'Why, what, how, what if: linking induction and experience',
      summary: 'Prince and Felder\'s bridge between the inductive cycle and Kolb.',
      simple:
        'Good inductive lessons answer four questions in order: why should I care, what are the facts and ideas, how do I do it, and what if I use it in new situations?',
      minutes: 8,
      learn: [
        'Plan a lesson around why, what, how and what if',
        'Explain how inductive teaching causes experiential learning',
      ],
      body: `Prince and Felder link the inductive learning cycle to Kolb's model through four focal questions:

| Step | Focus | What the teacher does |
|---|---|---|
| 1 | **Why** | Introduce a problem and motivate learners by relating it to their interests and experience |
| 2 | **What** | Present relevant facts, observations, principles, theories and methods, with chances to reflect |
| 3 | **How** | Give guided, hands-on practice in the methods and ways of thinking |
| 4 | **What if** | Encourage exploring consequences and new applications |

### Cause and effect

Inductive pedagogy **causes** experiential learning: learners face critical problems, analyse them, create strategies, plan and execute, evaluate their own execution, find gaps and fill them. While doing this they gain experience, reflect, form new concepts and integrate them with what they knew.`,
      tryIt: {
        title: 'Four questions',
        prompt:
          'Write the why, what, how and what if for your capstone topic, one line each.',
      },
      card: [
        'Why → what → how → what if.',
        'Inductive teaching produces experiential learning.',
      ],
      quiz: [
        [
          'Guided hands-on practice in the methods belongs to which focal question?',
          ['How', 'Why', 'What', 'What if'],
          0,
          'Step 3, guided practice, is the "how".',
        ],
        [
          'Relating a problem to learners\' interests to motivate them is the…',
          ['Why', 'What if', 'How', 'What'],
          0,
          'Step 1 addresses why learners should care.',
        ],
      ],
    },
    {
      id: 'ild-l10-5',
      title: 'Design Thinking and force-field analysis as inductive methods',
      summary: 'Two facilitation techniques where learners build concepts from their own experience.',
      simple:
        'Two methods make learners learn by doing: Design Thinking (meet people, find their problems, create and test a solution) and force-field analysis (set a goal, find what helps and what blocks it, then act on both).',
      minutes: 11,
      learn: [
        'Map Design Thinking\'s phases onto Kolb\'s cycle',
        'Run a force-field analysis with learners',
      ],
      body: `### Illustration A: Design Thinking

Six steps: **empathy → problem definition → ideation → prototype → testing → re-engineering**. It builds creativity, empathy and critical thinking. How it maps onto experiential learning:

| Design Thinking activity | Experiential learning effect |
|---|---|
| Diagnose problems, write a problem statement | Concrete experience |
| Generate creative ideas | Reflection, new cognitive output, new concepts |
| Build experimental prototypes | Active experimentation |
| Test with beneficiaries, record feedback | New concrete experience |
| Re-engineer from feedback | Reflection, new concepts, new experimentation |

### Illustration B: Force-field analysis (Kurt Lewin)

1. The learner sets a goal in a situation.
2. They analyse the situation to find **driving forces** (coaches, mentors, friends, supportive opinion leaders) and **inhibiting forces** (competitors, rivals, people in conflict with them).
3. They design interventions to **strengthen the drivers** and **weaken the inhibitors**.
4. They implement, see what happens, reflect, and re-engineer.

It builds critical thinking, creative thinking, problem solving and decision making.`,
      diagram: {
        title: 'Force-field analysis',
        mermaid: `flowchart LR
  D1[Driving forces] -->|strengthen| G((Goal))
  I1[Inhibiting forces] -.->|weaken| G`,
      },
      tryIt: {
        title: 'Your own force field',
        prompt:
          'Set one learning goal for yourself for this course. List three driving forces and three inhibiting forces, and one action for each.',
      },
      card: [
        'Design Thinking maps onto Kolb: diagnose, ideate, prototype, test, re-engineer.',
        'Force field: goal, drivers, inhibitors, interventions, reflect.',
        'Both are inductive: learners build concepts from their own experience.',
      ],
      quiz: [
        [
          'In force-field analysis, mentors and supportive opinion leaders are…',
          ['Driving forces', 'Inhibiting forces', 'Prototypes', 'Personas'],
          0,
          'They support momentum towards the goal.',
        ],
        [
          'Building experimental prototypes in Design Thinking corresponds to which Kolb stage?',
          ['Active experimentation', 'Reflective observation', 'Abstract conceptualisation', 'Concrete experience'],
          0,
          'Translating concepts into practice is active experimentation.',
        ],
        [
          'Who developed force-field analysis?',
          ['Kurt Lewin', 'David Kolb', 'Tim Brown', 'Robert Gagné'],
          0,
          'The book credits Kurt Lewin\'s field theory.',
        ],
      ],
    },
  ],
  [
    ['Inductive teaching starts with…', ['Practical experience', 'The theory', 'The final exam', 'A glossary'], 0, 'Experience first.', 'easy'],
    ['The STAR Legacy cycle begins with a…', ['Challenge', 'Lecture', 'Test', 'Glossary'], 0, 'Step 1 is the challenge.', 'easy'],
    ['Kolb\'s first stage is…', ['Concrete experience', 'Abstract conceptualisation', 'Active experimentation', 'Reflective observation'], 0, 'The cycle begins with concrete experience.', 'easy'],
    ['Force-field analysis identifies driving forces and…', ['Inhibiting forces', 'Prototypes', 'Personas', 'Rubrics'], 0, 'Drivers and inhibitors.', 'easy'],
    ['Learners reflect on a management game and analyse what happened. Kolb stage?', ['Reflective observation', 'Concrete experience', 'Active experimentation', 'Abstract conceptualisation'], 0, 'Reflection on experience.', 'medium'],
    ['Which focal question is about exploring consequences and new applications?', ['What if', 'Why', 'What', 'How'], 0, 'Step 4.', 'medium'],
    ['The STAR Legacy module was developed at…', ['Vanderbilt University', 'Florida State University', 'IDEO', 'Harvard'], 0, 'Vanderbilt\'s Learning Technology Center.', 'medium'],
    ['Testing a prototype with beneficiaries gives learners a…', ['New concrete experience', 'Lecture', 'Glossary', 'Certificate'], 0, 'Testing yields new concrete experience.', 'medium'],
    ['A session runs an exciting game and ends there. What is missing for experiential learning?', ['Reflection, concept-building and application', 'More games', 'A longer game', 'Nothing'], 0, 'The cycle must be completed.', 'hard'],
    ['What does the evidence note say about Kolb\'s four learning styles?', ['They have weak support; don\'t sort learners into fixed boxes', 'They are proven', 'They replace the cycle', 'They apply only to children'], 0, 'Use the cycle, not fixed style labels.', 'hard'],
  ]
);
