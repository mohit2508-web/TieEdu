// Module 1 — Start here: what instructional design is (book Prelude, Unit 1 intro, Unit 3 summary).
import { idModule } from './helpers';

export const module1 = idModule(
  1,
  'Start Here: What Instructional Design Is',
  'What instructional design means, how learner experience design adds to it, and how to get the most from this course.',
  [
    {
      id: 'ild-l1-1',
      title: 'What instructional design is',
      summary: 'The definition, the four jobs it covers, and why teaching needs design at all.',
      simple:
        'Instructional design means planning teaching on purpose. You first find out what learners need, then decide how to teach it, make the materials, and finally check whether people really learned.',
      minutes: 9,
      learn: [
        'Define instructional design in one sentence',
        'Name the four jobs an instructional designer does',
        'Explain why good teaching is designed, not improvised',
      ],
      body: `### Teaching on purpose

Most of us learned from teachers who taught the way they were taught. Sometimes it worked; often it did not. **Instructional design** is the discipline that replaces guesswork with a plan.

The book uses the **University of Michigan** definition:

> Instructional design is the **systematic development of instructional specifications**, using **learning and instructional theory**, to ensure the **quality of instruction**.

Put simply, it is the **whole process** of:

| Job | What it means | Example |
|---|---|---|
| **Analyse** | Find the learning needs and goals | New supervisors cannot give feedback without upsetting people |
| **Design** | Choose how to teach it | A short demo, then role plays with coaching |
| **Develop** | Build the materials and activities | A 10-minute video, a role-play script, a checklist |
| **Evaluate** | Check whether learning happened | Observe each supervisor giving real feedback |

### Theory, then practice

An instructional designer does not invent methods from nothing. They lean on **learning theories** (how people learn) and turn them into **instructional strategies** (what the teacher or the course actually does). This course follows the book in exactly that order: first the theories, then the design models that organise the work, then learner experience design.

### Why it matters

- **Learners' time is precious.** A designed lesson wastes less of it.
- **Results become predictable.** When you know why an activity works, you can repeat it.
- **You can improve.** A design can be evaluated and fixed; an improvised class is gone the moment it ends.

> **Instructional design = the needs of learners + what research says about learning + a plan you can test.**`,
      diagram: {
        title: 'The four jobs, in a loop',
        mermaid: `flowchart LR
  A[Analyse needs] --> D[Design the strategy]
  D --> V[Develop materials]
  V --> E[Evaluate learning]
  E -->|improve| A`,
      },
      example: {
        title: 'How the book frames it',
        text: 'The authors present each theory together with "the application of the essence of the theory into practice through learner-friendly instructional strategies". The point is never theory for its own sake: every idea must change what happens in a real lesson.',
      },
      tryIt: {
        title: 'Design something you already teach',
        prompt:
          'Pick one thing you explain often (a recipe, a formula, a software feature). Write four lines: (1) who needs it and why, (2) how you will teach it, (3) what material you will use, (4) how you will know they learned it.',
      },
      card: [
        'Instructional design is the systematic development of instruction using learning theory.',
        'Its four jobs: analyse needs, design strategy, develop materials, evaluate learning.',
        'Theories explain how people learn; strategies turn that into teaching.',
        'A designed lesson can be tested and improved.',
      ],
      quiz: [
        [
          'According to the University of Michigan definition, instructional design is the systematic development of instructional specifications using…',
          ['Learning and instructional theory', 'The teacher\'s personal preferences', 'The cheapest available technology', 'Textbook chapter order only'],
          0,
          'The definition says instruction is designed using learning and instructional theory, to ensure its quality.',
        ],
        [
          'Finding out that new supervisors cannot give feedback calmly is which job?',
          ['Analysing learning needs', 'Developing materials', 'Evaluating learning', 'Marketing the course'],
          0,
          'Spotting the gap between what people can do and what they need to do is needs analysis.',
        ],
        [
          'What turns a learning theory into something that happens in class?',
          ['An instructional strategy', 'A longer syllabus', 'A stricter exam', 'A bigger classroom'],
          0,
          'Strategies are the practical teaching moves that put a theory to work.',
        ],
        [
          'Why is a designed lesson easier to improve than an improvised one?',
          ['Its plan can be evaluated and changed', 'It never needs changing', 'It uses no theory', 'Learners are not asked anything'],
          0,
          'Because the design is written down and evaluated, you can see what to fix.',
        ],
      ],
    },
    {
      id: 'ild-l1-2',
      title: 'Instructional design and learner experience design',
      summary: 'Two lenses on the same goal: content and instruction, or the whole learning journey.',
      simple:
        'Instructional design mostly asks "what should I teach and in what order?". Learner experience design also asks "how does this feel for the learner, and what will they do?". Good courses use both.',
      minutes: 10,
      learn: [
        'Describe learner experience design (LXD) in your own words',
        'Name four differences the book draws between ID and LXD',
        'Explain why this course treats them as partners, not rivals',
      ],
      body: `### A wider lens

The book's prelude describes **Learner Experience Design (LXD)** as a holistic approach that goes deeper than traditional teaching: it looks at the learner's **emotional, cognitive and social needs**, and at everything they meet on the way: content, instruction, technology, assessment and environment.

Its key principles are **learner-centricity, engagement, relevance, accessibility and measurable outcomes**.

### Four differences the book draws

| | Instructional design | Learner experience design |
|---|---|---|
| **Focus** | Content: arranging and delivering instruction | Process: the learner's whole journey |
| **Direction** | Mostly **deductive**: theory first, then examples | Mostly **inductive**: activity first, theory after |
| **What it reads in learners** | Needs, problems, cognitive level | Also emotions and behaviour |
| **How it changes** | Structured, follows its models | Agile: changes with learners' feedback |

### Partners, not rivals

In practice the best courses use both. ID gives you the **tested theories and models** (you will meet 19 theories and 12 models in this course). LXD makes sure real people can **use** what you build, **enjoy** it and **apply** it. The book itself teaches ID first and then shows LXD as "the alternative paradigm" built on top of it.

> **ID asks: what and how to teach. LXD asks: what will this be like for the learner?**`,
      example: {
        title: 'Two voices',
        text: 'The book contrasts how each speaks to learners. Instructional design: "There is a series of content. Go through it sequentially. When you are ready, you shall be assessed." Learner experience design: "Let us start a journey. Can we share a story with you? Please tell us if you feel any problem."',
      },
      tryIt: {
        title: 'Rewrite one instruction',
        prompt:
          'Take one instruction you give learners ("Read chapter 4 and answer the questions"). Rewrite it the LXD way: start with an activity or a story, and say how the learner will use it.',
        hint: 'Begin with "Imagine you are…" or "Try this first…".',
      },
      mistakes: [
        { mistake: 'Treating LXD as only nicer visuals.', fix: 'LXD is about the whole journey: needs, emotions, activities and feedback, not decoration.' },
        { mistake: 'Throwing away theories because LXD is "new".', fix: 'LXD builds on instructional theories; it does not replace them.' },
      ],
      card: [
        'LXD looks at the learner\'s emotional, cognitive and social needs.',
        'ID is more content-focused and deductive; LXD more process-focused and inductive.',
        'LXD keeps changing with learner feedback.',
        'Strong courses use both lenses together.',
      ],
      quiz: [
        [
          'Which approach does the book link more strongly with learner experience design?',
          ['Inductive: activity first, theory after', 'Deductive: theory first, examples after', 'Lecture only', 'Memorisation drills'],
          0,
          'The book says LXD follows the inductive approach and designs practical activities first.',
        ],
        [
          'Which is one of the key LXD principles named in the book\'s prelude?',
          ['Accessibility', 'Longer exams', 'Fixed content', 'Teacher-centricity'],
          0,
          'The prelude lists learner-centricity, engagement, relevance, accessibility and measurable outcomes.',
        ],
        [
          'What does LXD read in learners that traditional ID often does not?',
          ['Their emotions and behaviour', 'Their roll numbers', 'Their handwriting', 'Their exam rank'],
          0,
          'The book says the LXD designer captures emotive and behavioural aspects as well as cognitive level.',
        ],
      ],
    },
    {
      id: 'ild-l1-3',
      title: 'How to use this course and your template kit',
      summary: 'The route through the course, the capstone, and the evidence notes.',
      simple:
        'The course goes from theories, to design models, to learner experience design, and ends with you designing a real lesson. Do the small activities as you go: they build your final project.',
      minutes: 7,
      learn: [
        'Describe the route through the 14 modules',
        'Know what the capstone asks you to make',
        'Understand what an "Evidence note" is',
      ],
      body: `### The route

1. **Modules 2–5: learning theories.** 19 theories from the book, each with a worked example.
2. **Modules 6–7: design models.** ADDIE, SAM, ASSURE, Backward Design and eight more, plus Kirkpatrick for evaluation.
3. **Modules 8–9: learner experience design.** What it is, the team, empathy maps and personas.
4. **Modules 10–13: going deeper.** Inductive teaching and Kolb's cycle, Bloom's revised taxonomy, metacognition, Education 5.0.
5. **Module 14: Design Thinking and your capstone.**

### The capstone

At the end you design **one real 60-minute learning experience** for people you actually teach or train: a persona, objectives at the right Bloom level, a chosen model, activities, an assessment and a Kirkpatrick evaluation plan. Every "Try it yourself" in the course is a small piece of it, so keep your answers in one notebook or document.

### Evidence notes

Some classic ideas in education have been tested again since they were first written down. Where research disagrees with a popular claim, the lesson keeps the book's idea and adds a short **Evidence note** so you can teach with confidence. You will see the first ones in Module 3.

### A good rhythm

- One lesson a day, 10 minutes.
- Do the quick check straight after the lesson.
- Do each module test after a night's sleep: you will remember more.

> **You learn design by designing. Do every "Try it yourself".**`,
      tryIt: {
        title: 'Choose your capstone learners',
        prompt:
          'Write one line about the group you will design for in your capstone: who they are, what they need to be able to do, and roughly how many of them there are.',
        hint: 'Example: "Twenty first-year B.Com students who must be able to read a balance sheet."',
      },
      card: [
        'Route: theories → models → LXD → deeper ideas → capstone.',
        'The capstone is a real 60-minute learning experience you design.',
        'Evidence notes flag where research has moved on.',
        'Keep every "Try it yourself" answer: they build the capstone.',
      ],
      quiz: [
        [
          'What will you design in the capstone?',
          ['One real 60-minute learning experience', 'A full university degree', 'A marketing poster', 'A software application'],
          0,
          'The capstone is one complete 60-minute learning experience for learners you know.',
        ],
        [
          'What is an "Evidence note" in this course?',
          ['A short note where later research disagrees with a popular claim', 'A list of exam answers', 'A certificate requirement', 'A note from the course admin'],
          0,
          'Evidence notes keep the book\'s idea and add what research has since found.',
        ],
      ],
    },
  ],
  [
    ['Instructional design is best described as…', ['The systematic development of instruction using learning theory', 'Decorating slides', 'Writing exam papers', 'Choosing a learning platform'], 0, 'It is the systematic development of instruction based on theory.', 'easy'],
    ['Which is NOT one of the four jobs of instructional design?', ['Printing certificates', 'Analysing needs', 'Developing materials', 'Evaluating learning'], 0, 'The four jobs are analyse, design, develop and evaluate.', 'easy'],
    ['Theories explain how people learn; what turns them into teaching?', ['Instructional strategies', 'Timetables', 'Attendance rules', 'Fee structures'], 0, 'Strategies are the practical teaching moves.', 'easy'],
    ['LXD looks at the learner\'s…', ['Emotional, cognitive and social needs', 'Only exam marks', 'Only attendance', 'Only device type'], 0, 'The prelude names emotional, cognitive and social needs.', 'easy'],
    ['Which pairing matches the book\'s comparison?', ['ID: more deductive; LXD: more inductive', 'ID: inductive; LXD: deductive', 'Both are only deductive', 'Neither uses theory'], 0, 'The book places ID with deduction and LXD with induction.', 'medium'],
    ['The book says LXD differs from ID by being more…', ['Agile and changeable with learner feedback', 'Rigid and fixed', 'Focused on the teacher', 'Expensive'], 0, 'LXD is described as agile and resilient.', 'medium'],
    ['Checking whether supervisors can now give feedback well is which job?', ['Evaluating learning', 'Analysing needs', 'Developing materials', 'Designing strategy'], 0, 'Checking the result is evaluation.', 'medium'],
    ['Why does this course treat ID and LXD as partners?', ['LXD builds on ID\'s theories and models', 'They are the same thing', 'ID is out of date', 'LXD has no methods'], 0, 'LXD is built on top of tested ID theories.', 'medium'],
    ['"Let us start a journey. Can we share a story with you?" sounds like…', ['Learner experience design', 'Traditional instructional design', 'An exam notice', 'A fee reminder'], 0, 'The book uses these lines for how LXD speaks to learners.', 'hard'],
    ['A course has excellent content but learners find it confusing and dull. Which lens was missing?', ['Learner experience design', 'Needs analysis only', 'Subject expertise', 'Evaluation'], 0, 'LXD makes sure people can use, enjoy and apply what is built.', 'hard'],
  ]
);
