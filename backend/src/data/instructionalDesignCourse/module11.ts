// Module 11 — Growing cognitive and emotional competence (book Unit 5, pp. 96-104).
import { idModule } from './helpers';

export const module11 = idModule(
  11,
  'Growing Cognitive and Emotional Competence',
  'Bloom\'s revised taxonomy, five ready-made interventions to move learners up a level, and Design Thinking for empathy, communication and collaboration.',
  [
    {
      id: 'ild-l11-1',
      title: 'Bloom\'s revised taxonomy: remember to create',
      summary: 'Anderson and Krathwohl\'s six levels, and how to write objectives at each.',
      simple:
        'Thinking has six levels, from easiest to hardest: remember, understand, apply, analyse, evaluate, create. Good objectives say which level you want, using an action verb for that level.',
      minutes: 10,
      learn: [
        'Name the six levels in order',
        'Write an objective at each level with a fitting verb',
        'Check that tests match the level of the objective',
      ],
      body: `**L. W. Anderson and D. R. Krathwohl (2001)** revised Bloom's taxonomy into six levels, from lowest to highest:

| Level | Learners can… | Useful verbs |
|---|---|---|
| **1. Remember** | Recall the basic facts of a concept | list, name, define, recall |
| **2. Understand** | Explain its subtleties | explain, summarise, classify, give an example |
| **3. Apply** | Use it in practical situations | use, carry out, solve, demonstrate |
| **4. Analyse** | Break it down; compare with similar concepts | compare, distinguish, organise, find the cause |
| **5. Evaluate** | Judge concepts and practices for their effectiveness | judge, critique, justify, rank |
| **6. Create** | Produce a new concept, model or paradigm | design, compose, plan, invent |

### Match the test to the level

A common fault: objectives say "analyse" or "evaluate", but the test asks learners to *remember* definitions. Write the objective first, then make sure the assessment asks for the same level (Backward Design again).

**Example objectives for role play as a training method:**
- Remember: *list* the steps of a role play.
- Apply: *run* a 15-minute role play with a new group.
- Evaluate: *judge* which of two role plays better builds empathy, with reasons.
- Create: *design* an original role play for a new theme.`,
      diagram: {
        title: 'Six levels',
        mermaid: `flowchart BT
  R[Remember] --> U[Understand] --> A[Apply] --> N[Analyse] --> E[Evaluate] --> C[Create]`,
      },
      tryIt: {
        title: 'Objectives up the ladder',
        prompt:
          'Write three objectives for your capstone at three different levels. Underline the verb in each. Then check that your assessment asks for those same levels.',
      },
      card: [
        'Remember, understand, apply, analyse, evaluate, create.',
        'Use a verb that fits the level.',
        'The test must ask for the same level as the objective.',
      ],
      quiz: [
        [
          'Which level is the highest in the revised taxonomy?',
          ['Create', 'Evaluate', 'Analyse', 'Apply'],
          0,
          'Creating is level 6.',
        ],
        [
          '"Compare role play with structured simulation" is which level?',
          ['Analyse', 'Remember', 'Create', 'Understand'],
          0,
          'Comparative analysis is the analyse level.',
        ],
        [
          'An objective says "evaluate" but the test asks for definitions. What is wrong?',
          ['The test does not match the level of the objective', 'Nothing', 'The verb is too easy', 'Definitions are the highest level'],
          0,
          'Assessment must target the same cognitive level.',
        ],
        [
          'Who revised Bloom\'s taxonomy in 2001?',
          ['Anderson and Krathwohl', 'Kirkpatrick', 'Kolb', 'Wiggins and McTighe'],
          0,
          'L. W. Anderson and D. R. Krathwohl.',
        ],
      ],
    },
    {
      id: 'ild-l11-2',
      title: 'Moving learners up one level: five interventions',
      summary: 'The book\'s inductive interventions for learners stuck at each level.',
      simple:
        'First find the level where a learner is stuck. Then give the activity that lifts them one step: real incidents to understand, guided practice to apply, comparison to analyse, judging against a standard to evaluate, and problem solving or SCAMPER to create.',
      minutes: 11,
      learn: [
        'Choose an inductive intervention for each stuck level',
        'Use SCAMPER to build creative competence',
      ],
      body: `The book identifies each learner's **entry behaviour** through empathetic interaction, sets the next objective, and uses **inductive** interventions:

| Category | Stuck at | Intervention |
|---|---|---|
| **1** | Remember, not understand | Observe practical incidents → reflect and form a concept → then read the relevant theory → link the two |
| **2** | Understand, not apply | Expose to practical situations; build self-confidence; guide and support during application; appreciate effort; document experiences; reflect; form new concepts |
| **3** | Apply, not analyse | (a) Compare five theories or models: sort common and different features. (b) Analyse an integrated learning system and trace the styles and preferences it serves |
| **4** | Analyse, not evaluate | (a) Teach three vocational skills to rural youth, then later evaluate which one generated the most livelihood. (b) Rate five people's application against a valid SOP |
| **5** | Evaluate, not create | (a) Solve a real problem: ideas → compare → choose the most cost-effective → draw it as a flowchart or mind map. (b) Improve a gamified learning app with **SCAMPER** |

### SCAMPER, from the book's example

Substitute the method · Combine it with another · Adjust it for many schools · Modify it to the revised curriculum · Put it to other uses (emotional intelligence too) · Eliminate the superfluous · Reverse it for high-school students.`,
      tryIt: {
        title: 'SCAMPER one lesson',
        prompt:
          'Apply at least four SCAMPER letters to one activity you use. Which change would you actually try?',
      },
      card: [
        'Find the stuck level, then lift one step.',
        'Understand: incidents then theory. Apply: guided practice.',
        'Analyse: compare. Evaluate: judge against outcomes or an SOP.',
        'Create: real problems and SCAMPER.',
      ],
      quiz: [
        [
          'A learner can analyse but not evaluate. Which intervention fits?',
          ['Rating several people\'s application against a valid SOP', 'Memorising definitions', 'Watching a lecture', 'Copying notes'],
          0,
          'Judging against a standard builds evaluative competence.',
        ],
        [
          'In SCAMPER, "E" stands for…',
          ['Eliminate', 'Evaluate', 'Explain', 'Enjoy'],
          0,
          'Eliminate the superfluous.',
        ],
        [
          'For a learner who remembers but does not understand, the book suggests…',
          ['Observing practical incidents, reflecting, then linking to theory', 'A longer definition', 'A harder exam', 'Skipping to creation'],
          0,
          'Inductive: incidents and reflection first, then theory.',
        ],
      ],
    },
    {
      id: 'ild-l11-3',
      title: 'Design Thinking for empathy, communication and collaboration',
      summary: 'How an inductive Design Thinking project builds emotional and social competencies.',
      simple:
        'When learners use Design Thinking for real people, they practise empathy by listening to them, communication by talking with many people, relationship-building by earning trust, and collaboration by creating solutions together.',
      minutes: 8,
      learn: [
        'Explain how Design Thinking builds four social and emotional competencies',
        'Plan a project that exercises them',
      ],
      body: `The book shows how Design Thinking, used as an inductive pedagogy, develops emotional and social competencies:

| Competency | In Design Thinking | What learners gain |
|---|---|---|
| **Empathy** | Practitioners empathise with problem-stricken users and find the root cause of each problem | Learners empathise with a target audience; their intrinsic empathy is ventilated |
| **Effective communication** | Practitioners talk with users, team members, experts, local influencers | Learners practise communicating with many kinds of people |
| **Interpersonal relationships** | Practitioners build trusting, empathetic relationships with users and stakeholders | Learners build relationships with primary and associate audiences |
| **Collaboration** | Practitioners co-create solutions with experts and beneficiaries | Learners learn to collaborate with the audience and all stakeholders |

These are exactly the competencies that lectures rarely build.`,
      tryIt: {
        title: 'Plan the people',
        prompt:
          'For a Design Thinking mini-project in your capstone, list who learners will talk to (users, experts, influencers) and one thing each conversation should achieve.',
      },
      card: [
        'Design Thinking builds empathy, communication, relationships and collaboration.',
        'It does so because learners work with real people.',
      ],
      quiz: [
        [
          'Co-creating solutions with experts and beneficiaries builds…',
          ['Collaboration', 'Rote memory', 'Typing speed', 'Exam technique'],
          0,
          'Co-creation develops collaborative competence.',
        ],
        [
          'Why does Design Thinking build social competencies that lectures rarely build?',
          ['Learners work with real people throughout the process', 'It has more slides', 'It has a longer exam', 'It avoids people'],
          0,
          'Interaction with users and stakeholders is built into every phase.',
        ],
      ],
    },
  ],
  [
    ['The lowest level of the revised taxonomy is…', ['Remember', 'Create', 'Apply', 'Evaluate'], 0, 'Remember is level 1.', 'easy'],
    ['"Design an original role play" is which level?', ['Create', 'Understand', 'Remember', 'Apply'], 0, 'Designing something new is creating.', 'easy'],
    ['SCAMPER is a technique for…', ['Creative thinking', 'Memorising', 'Attendance', 'Grading'], 0, 'It builds creative competence.', 'easy'],
    ['Empathy, communication, relationships and collaboration are…', ['Emotional and social competencies', 'Exam formats', 'Design models', 'Media types'], 0, 'They are emotional and social competencies.', 'easy'],
    ['"Run a 15-minute role play with a new group" is which level?', ['Apply', 'Analyse', 'Remember', 'Create'], 0, 'Using it in practice is applying.', 'medium'],
    ['A learner applies well but cannot compare models. Which category of intervention?', ['Category 3: compare theories and sort features', 'Category 1: incidents then theory', 'Category 5: SCAMPER', 'None'], 0, 'Analysis is built through comparison.', 'medium'],
    ['"Put to other uses" in SCAMPER might mean…', ['Using a learning method for emotional intelligence too', 'Deleting the method', 'Copying it exactly', 'Grading it'], 0, 'Re-engineer it for another purpose.', 'medium'],
    ['In the book\'s evaluation intervention, learners later judge which vocational skill…', ['Generated the most livelihood for rural youth', 'Was easiest to teach', 'Cost the least', 'Was most popular online'], 0, 'They evaluate socio-economic outcomes.', 'medium'],
    ['Why must assessment match the level of the objective?', ['Otherwise you measure a different skill from the one you taught', 'Tests must always be easy', 'Objectives do not matter', 'Only creation can be tested'], 0, 'Alignment ensures you measure what you intended.', 'hard'],
    ['A learner evaluates well but has never created anything. Best next activity?', ['Solve a real problem: generate, compare and map ideas, or SCAMPER an app', 'Memorise more definitions', 'Repeat the evaluation task', 'Watch a lecture'], 0, 'Category 5 interventions build creation.', 'hard'],
  ]
);
