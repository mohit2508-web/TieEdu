// Module 12 — Metacognition (book Unit 6, pp. 105-119).
import { idModule } from './helpers';

export const module12 = idModule(
  12,
  'Metacognition',
  'Teaching people to think about their own thinking: the four kinds of knowledge, reflection prompts for every level, and a worked example.',
  [
    {
      id: 'ild-l12-1',
      title: 'Four kinds of knowledge, including metacognitive',
      summary: 'Factual, conceptual, procedural and metacognitive knowledge (Anderson and Krathwohl).',
      simple:
        'There are four kinds of knowledge: facts, ideas that connect facts, how to do things, and knowing about your own thinking. The last one, metacognition, helps learners plan, check and improve how they learn.',
      minutes: 9,
      learn: [
        'Define the four kinds of knowledge',
        'Give an example of each',
        'Explain why metacognition matters',
      ],
      body: `Anderson and Krathwohl's taxonomy has a second dimension, **knowledge**:

| Type | Meaning | Sub-types |
|---|---|---|
| **Factual** | Basic elements learners must know | Terminology; specific details and elements |
| **Conceptual** | How the basic elements fit together in a larger structure | Classifications and categories; principles and generalisations; theories, models and structures |
| **Procedural** | How to do something; methods and criteria | Subject-specific skills and algorithms; techniques and methods; when to use which procedure |
| **Metacognitive** | Knowledge of cognition, and awareness of one's own | Strategic knowledge; knowledge about cognitive tasks (contextual, conditional); self-knowledge |

### Why metacognition matters

Learners who know **how they learn** can plan their study, notice when they don't understand, and change strategy. That is what makes people independent, lifelong learners. The book's Unit 6 cover sums it up as **plan → monitor → evaluate**.`,
      diagram: {
        title: 'Metacognitive loop',
        mermaid: `flowchart LR
  P[Plan how to learn] --> M[Monitor understanding]
  M --> E[Evaluate what worked]
  E --> P`,
      },
      tryIt: {
        title: 'Your own metacognition',
        prompt:
          'Think about how you learned the last module. What worked, what did not, and what will you do differently in the next one?',
      },
      card: [
        'Factual, conceptual, procedural, metacognitive.',
        'Metacognition: knowing and steering your own thinking.',
        'Plan, monitor, evaluate.',
      ],
      quiz: [
        [
          'Knowing when to use which procedure is part of which knowledge type?',
          ['Procedural', 'Factual', 'Conceptual', 'Metacognitive'],
          0,
          'Criteria for when to use procedures sit under procedural knowledge.',
        ],
        [
          'Self-knowledge belongs to…',
          ['Metacognitive knowledge', 'Factual knowledge', 'Conceptual knowledge', 'Procedural knowledge'],
          0,
          'Self-knowledge is a sub-type of metacognitive knowledge.',
        ],
        [
          'Theories, models and structures are part of…',
          ['Conceptual knowledge', 'Factual knowledge', 'Procedural knowledge', 'Metacognitive knowledge'],
          0,
          'They are listed under conceptual knowledge.',
        ],
      ],
    },
    {
      id: 'ild-l12-2',
      title: 'Reflection prompts for every level',
      summary: 'What LXD strategists ask learners at each level, from remember to create.',
      simple:
        'At every level of thinking, learners can ask themselves useful questions: how well can I do this, why, what is hard, what strategy helps, and how does the situation affect me? Answering them builds metacognition.',
      minutes: 11,
      learn: [
        'Write reflection prompts for each of the six levels',
        'Know the common pattern across all six',
      ],
      body: `The book gives reflection areas for every level. They follow one pattern, which you can reuse anywhere:

1. **My capacity:** how strong am I at this kind of thinking?
2. **The task:** do I understand this task and its goal?
3. **The logic:** what is the reason behind this task?
4. **Strategies:** which techniques help me do it?
5. **Challenges:** what makes it hard?
6. **Countering challenges:** what helps me overcome them?
7. **The situation:** how does the context affect my work?
8. **Reflection in action:** do I reflect *while* doing it, not only after?

### Level-specific examples from the book

- **Remember:** Why do I remember some facts but not others? Is my retention goal-driven? Is it a conscious effort, and which techniques do I use?
- **Understand:** Which inputs were hard to decipher, and why? Which techniques clear that up?
- **Apply:** Do I have the conceptual clarity and practical skill to apply this? What role does guidance play?
- **Analyse:** How sharp is my analytical acumen? Can I compare concepts with distinguishing features?
- **Evaluate:** How strong is my evaluative flair? What strategies help me judge?
- **Create:** How creative am I? What adversities does a creative task bring, and how do I dilute them?

Outcome: learners can **rationally justify** their own thinking, diagnose their own capacity, and choose strategies on purpose.`,
      tryIt: {
        title: 'A reflection card',
        prompt:
          'Write a five-question reflection card your capstone learners will fill after the main activity, using the eight-part pattern.',
      },
      card: [
        'Same pattern at every level: capacity, task, logic, strategies, challenges, counters, situation, reflection in action.',
        'Learners learn to justify and steer their own thinking.',
      ],
      quiz: [
        [
          '"Why can I remember some facts but not others?" is a prompt at which level?',
          ['Remember', 'Create', 'Evaluate', 'Apply'],
          0,
          'It reflects on retention and recall.',
        ],
        [
          'What does "reflection in action" mean?',
          ['Reflecting while doing the task, not only after', 'Reflecting only after the exam', 'Never reflecting', 'Reflecting on someone else\'s work'],
          0,
          'The book stresses reflecting during implementation.',
        ],
        [
          'What is the main outcome of these reflection prompts?',
          ['Learners can justify and steer their own thinking', 'Learners memorise more definitions', 'Learners finish faster', 'Teachers grade less'],
          0,
          'They build metacognitive competence.',
        ],
      ],
    },
    {
      id: 'ild-l12-3',
      title: 'Worked example: community development practitioners',
      summary: 'Self-reflection questions for analysing, evaluating and creating, with sample answers.',
      simple:
        'The book shows real professionals asking themselves reflection questions during their work: analysing a community\'s resources, evaluating a project, and designing a new one. Their answers show what metacognition looks like in practice.',
      minutes: 10,
      learn: [
        'Read self-reflection in practice at three levels',
        'Write your own self-reflection for a task',
      ],
      body: `The book focuses on **self-reflection** instead of facilitator-driven probing.

### Analysing: a "Community Resource Analysis" task

- *Am I endowed with analytical acumen?* "I have analysed my past performances and concluded that I have analytical prowess."
- *Do I understand the task?* "I have read the Project Charter; it is clear and fits my previous knowledge."
- *What is its logic?* "Without this analysis we cannot find the resource gap in the community."
- *What challenges?* "I can anticipate situational challenges, so I have contingency plans."
- *Situational impact?* "If the analysis is done in the field with local people, it will be more authentic."
- *Reflection?* "Following Agile, I will reflect during the task, not only at the end."

### Evaluating: a "Community Development Evaluation" task

- The Terms of Reference had grey areas; "I discussed the ambiguities with my reporting authority."
- Challenge: beneficiaries may show subjective bias. Counter: probing or projective techniques.
- Situation: beneficiaries do fatiguing work in the unorganised sector, so "I will evaluate in the workplace."

### Creating: a "Need-based Project Design" task

- Clarity from analysing the last project's evaluation report and its outcome gaps.
- Challenge: ambiguity and complexity of new inputs. Counter: help beneficiaries see the benefits so they embrace the change.
- Reflection: prototype each project component and get it verified by the team and beneficiaries.`,
      tryIt: {
        title: 'Your self-reflection',
        prompt:
          'Answer the six questions (acumen, clarity, logic, strategies, challenges, situation) for designing your capstone.',
      },
      card: [
        'Self-reflection, not just facilitator probing.',
        'Clarify ambiguity early; plan for challenges; consider the situation.',
        'Reflect during the task, Agile-style.',
      ],
      quiz: [
        [
          'The evaluator found grey areas in the Terms of Reference. What did they do?',
          ['Discussed the ambiguities with their reporting authority', 'Ignored them', 'Cancelled the project', 'Guessed'],
          0,
          'They clarified ambiguities before starting.',
        ],
        [
          'Why does the evaluator decide to evaluate at the beneficiaries\' workplace?',
          ['They do fatiguing work in the unorganised sector', 'It is cheaper', 'The office was closed', 'The book requires it'],
          0,
          'Situational awareness of the beneficiaries\' drudgery.',
        ],
        [
          'How does the project designer plan to reflect during design?',
          ['By prototyping components and getting them verified', 'By waiting until the end', 'By not involving beneficiaries', 'By skipping evaluation'],
          0,
          'Continuous prototyping and verification.',
        ],
      ],
    },
  ],
  [
    ['The four knowledge types are factual, conceptual, procedural and…', ['Metacognitive', 'Emotional', 'Digital', 'Physical'], 0, 'Metacognitive knowledge.', 'easy'],
    ['Terminology belongs to…', ['Factual knowledge', 'Metacognitive knowledge', 'Procedural knowledge', 'Conceptual knowledge'], 0, 'Knowledge of terminology is factual.', 'easy'],
    ['Metacognition is…', ['Awareness of and control over one\'s own thinking', 'Memorising facts', 'A design model', 'A type of test'], 0, 'Knowing about one\'s own cognition.', 'easy'],
    ['The cover of Unit 6 shows which loop?', ['Plan, monitor, evaluate', 'Read, write, repeat', 'Watch, copy, submit', 'Test, grade, forget'], 0, 'Plan, monitor, evaluate.', 'easy'],
    ['Knowledge of subject-specific techniques and methods is…', ['Procedural', 'Factual', 'Conceptual', 'Metacognitive'], 0, 'Listed under procedural knowledge.', 'medium'],
    ['"What makes this task hard for me, and what helps?" reflects on…', ['Challenges and countering them', 'Terminology', 'Attendance', 'Fees'], 0, 'Challenges and cognitive stratagems.', 'medium'],
    ['The book focuses on self-reflection instead of…', ['Facilitator-driven probing', 'Learning', 'Projects', 'Communities'], 0, 'Self-reflection over facilitator probing.', 'medium'],
    ['Beneficiaries may show subjective bias in an evaluation. The book\'s counter is…', ['Probing or projective strategies', 'Ignoring their views', 'Ending the evaluation', 'Paying them more'], 0, 'Probing or projective strategies elicit genuine views.', 'medium'],
    ['Why do learners with metacognitive skill become more independent?', ['They can plan, notice gaps and change strategy themselves', 'They need no content', 'They skip practice', 'They avoid feedback'], 0, 'Metacognition lets learners steer their own learning.', 'hard'],
    ['Reflecting during a task rather than only after it is linked in the book to…', ['The Agile philosophy', 'Rote learning', 'Linear ADDIE', 'Skimming organisers'], 0, 'The practitioner cites Agile for continual reflection.', 'hard'],
  ]
);
