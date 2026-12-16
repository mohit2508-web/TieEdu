// Module 8 — Learner Experience Design (book Unit 3, pp. 63-74).
import { idModule } from './helpers';

export const module8 = idModule(
  8,
  'Learner Experience Design',
  'What LXD is, how it improves digital learning, the team that builds it, and how it differs from traditional instructional design.',
  [
    {
      id: 'ild-l8-1',
      title: 'What learner experience design is',
      summary: 'Its aim, its research component and its design component.',
      simple:
        'Learner experience design tries to make learning comfortable and even joyful. First you research your learners closely, then you design materials and activities that fit them.',
      minutes: 10,
      learn: [
        'State the broad aim of LXD',
        'Describe its research and design components',
        'List the objectives of each component',
      ],
      body: `The book defines LXD by its intent: **comfortable and joyful learning experiences**, through easy access to engaging digital materials that are **understandable, user-friendly and application-oriented**. It has two components.

### 1. The research component

Its objectives:
- classify learners into **target segments** of similar learners;
- understand each segment's **learning objectives**;
- know their **cognitive level**, learning process and preferences;
- understand the **problems** they face while learning.

### 2. The design component

Broad aim: **a comfortable and joyful experience throughout**. Specific objectives:
- materials that meet learners' objectives;
- a judicious blend of inputs and activities matched to their level;
- inputs learners can retain, comprehend, apply, analyse and evaluate;
- learning processes free of psychosocial obstacles;
- freeing learners from old, cumbersome ways of learning;
- igniting creativity through varied creative activities;
- raising the cognitive level of every segment.

> **Research first, design second.** LXD that skips the research is just decoration.`,
      diagram: {
        title: 'The two components',
        mermaid: `flowchart LR
  R[Research: segments, objectives, levels, problems] --> D[Design: materials, activities, process]
  D --> X[Comfortable, joyful learning]
  X -->|feedback| R`,
      },
      tryIt: {
        title: 'Segment your learners',
        prompt:
          'Split the learners you teach into two or three segments. For each, write one learning objective and one problem they face.',
      },
      card: [
        'LXD aims at comfortable, joyful, application-oriented learning.',
        'Research component: segments, objectives, levels, problems.',
        'Design component: materials and activities that fit each segment.',
      ],
      quiz: [
        [
          'Classifying learners into target segments of similar learners belongs to which LXD component?',
          ['Research', 'Design', 'Evaluation', 'Marketing'],
          0,
          'Segmentation is an objective of the research component.',
        ],
        [
          'The broad objective of the design component is…',
          ['A comfortable and joyful experience throughout learning', 'Longer content', 'Harder exams', 'Lower costs only'],
          0,
          'The book states this as the broad objective.',
        ],
        [
          'Why must research come before design in LXD?',
          ['Design must fit what learners actually need and struggle with', 'Research is cheaper', 'Design is optional', 'It is a legal rule'],
          0,
          'Without research, the design cannot fit the learners.',
        ],
      ],
    },
    {
      id: 'ild-l8-2',
      title: 'Ten ways LXD makes digital learning better',
      summary: 'From learner-centred design to collaboration in the team.',
      simple:
        'LXD makes online learning better in ten ways: it is built around learners, easy to use and accessible, consistent, interactive, well organised, tested early, quick to load, always improving, pleasant, and made by a team that talks.',
      minutes: 10,
      learn: [
        'List the ten benefits the book describes',
        'Check a digital course against them',
      ],
      body: `The book lists ten ways LXD helps build engaging, learner-friendly digital materials:

1. **Learner-centred design:** empathy for learners, and **personas** describing each learner.
2. **Usability and accessibility:** simple navigation, and materials that meet accessibility standards such as **WCAG**, so learners with disabilities can use them.
3. **Consistent design:** the same colours, fonts and layouts throughout.
4. **Engagement:** quizzes, simulations and gamification.
5. **Content presentation:** clear information architecture and multimedia that clarifies hard parts.
6. **Prototyping and testing:** learners test prototypes before launch.
7. **Performance and load times:** fast pages, and responsive design for desktop, tablet and phone.
8. **Continuous improvement:** an agile approach; every reported problem gets addressed.
9. **Positive psychological experience:** enjoyment and motivation, less stress and cognitive load.
10. **Collaboration and communication:** a cross-functional team that talks openly.`,
      tryIt: {
        title: 'Ten-point check',
        prompt:
          'Open any online course you have used. Score it 0, 1 or 2 on each of the ten points. Which two scored lowest?',
      },
      mistakes: [
        { mistake: 'Ignoring accessibility because "our learners don\'t need it".', fix: 'Follow WCAG: captions, contrast, keyboard use and alt text help everyone.' },
      ],
      card: [
        'Learner-centred, usable and accessible, consistent, engaging.',
        'Well organised, tested early, fast and responsive.',
        'Always improving, pleasant, built by a communicating team.',
      ],
      quiz: [
        [
          'Which standard does the book name for accessible e-learning?',
          ['WCAG', 'ISO 9001', 'GAAP', 'IFRS'],
          0,
          'The book names the Web Content Accessibility Guidelines (WCAG).',
        ],
        [
          'Making a course work on phones, tablets and desktops falls under…',
          ['Performance and responsive design', 'Brand positioning', 'Summative evaluation', 'Skimming'],
          0,
          'Responsive design is part of performance and load times.',
        ],
        [
          'Quizzes, simulations and gamification are listed under…',
          ['Engagement', 'Consistency', 'Load times', 'Collaboration'],
          0,
          'They are the interactive elements for engagement.',
        ],
      ],
    },
    {
      id: 'ild-l8-3',
      title: 'The LXD team',
      summary: 'Who does what: LX designer, content writer, UI and interaction designers, IA, UI writers, developers.',
      simple:
        'A good digital course is made by a team: someone who studies the learners, someone who writes the content, people who design the screens and interactions, someone who organises the information, someone who writes the small on-screen words, and developers who build it.',
      minutes: 9,
      learn: [
        'Name the roles in an LXD team',
        'Say what each role contributes',
      ],
      body: `| Role | What they do |
|---|---|
| **Learner experience designer** | Researches learners' objectives, level, preferences, needs, problems and strengths; designs contents and processes for joyful, experiential learning; re-engineers from feedback; coordinates the team |
| **Learning content writer** | Drafts the content from the subject experts' and the LX designer's inputs |
| **UI and interaction designers** | Design visuals, layout, colours, images, flowcharts and navigation buttons; make the system interactive (feedback to activities, step-by-step problems, answering queries) |
| **Information architects** | Structure and organise all inputs and activities in a logical sequence, in the interface and the database |
| **UI writers** | Write the micro-copy: how to navigate, which button to press, and helpful messages when learners get stuck |
| **Developers** | Build the learning portal with an interactive interface and a robust database |

### A one-person team?

Many teachers do all six jobs alone. Knowing the roles still helps: it tells you which "hat" you are wearing, and which part you may be neglecting (usually information architecture and the micro-copy).`,
      tryIt: {
        title: 'Your missing hat',
        prompt:
          'Which of the six roles do you do worst when you make learning material? Write one small habit that would cover it.',
      },
      card: [
        'LX designer, content writer, UI/interaction designers, information architects, UI writers, developers.',
        'The LX designer researches learners and coordinates the team.',
        'Solo creators wear all the hats; know which one you neglect.',
      ],
      quiz: [
        [
          'Who writes the micro-copy that tells learners which button to press?',
          ['UI writers', 'Developers', 'Information architects', 'Content writers'],
          0,
          'UI writers write navigational micro-copy and help messages.',
        ],
        [
          'Who structures inputs and activities in a logical sequence in the interface and database?',
          ['Information architects', 'UI writers', 'Learning content writers', 'Learners'],
          0,
          'Information architects organise the information.',
        ],
        [
          'Who coordinates all the members of the team?',
          ['The learner experience designer', 'The developer', 'The learner', 'The UI writer'],
          0,
          'The book gives coordination to the LX designer.',
        ],
      ],
    },
    {
      id: 'ild-l8-4',
      title: 'Why LXD is gaining ground',
      summary: 'Focus on the learner, a holistic approach, technology, outcomes and agility.',
      simple:
        'LXD is becoming popular because it fits each learner, looks at the whole journey including feelings, uses data and adaptive technology, focuses on real-world skills, and keeps improving quickly.',
      minutes: 9,
      learn: [
        'Give five reasons LXD is gaining ground',
        'Explain adaptive learning and data-driven design',
      ],
      body: `The book gives five reasons:

**1. Focus on the learner.** Personalisation instead of "one size fits all"; experiential learning through gamification, interactive exercises, virtual tours, role plays and simulations; design around each learner's context, environment and goals.

**2. A holistic approach.** Beyond delivering content: the emotional and psychological side, and every touchpoint with content, peers and instructors. **Cross-functional collaboration** (UI design, UI writing, information architecture, IT, animation) is a critical success factor.

**3. Integration of technology.** **Adaptive learning** adjusts inputs to each learner's performance and feedback. **Data-driven design** analyses behaviour, engagement and outcomes to keep improving.

**4. Emphasis on outcomes.** Real-world application: instead of describing strategic planning step by step, present real bottlenecks and ask learners to build strategies to overcome them. Measurable behaviour change and competency development.

**5. An iterative, agile process.** Rapid prototyping and testing, continuous feedback, and resilience, compared with the more linear and rigid processes often linked to traditional ID.`,
      tryIt: {
        title: 'Turn a description into a bottleneck',
        prompt:
          'Take a topic you usually describe step by step. Rewrite it as a real bottleneck learners must solve.',
      },
      card: [
        'Personal, holistic, technology-supported, outcome-focused, agile.',
        'Adaptive learning adjusts to each learner\'s performance.',
        'Cross-functional collaboration is a critical success factor.',
      ],
      quiz: [
        [
          'A system that changes the next lesson based on a learner\'s quiz results is an example of…',
          ['Adaptive learning', 'Linear sequencing', 'A KWL chart', 'Brand positioning'],
          0,
          'Adaptive learning adjusts inputs based on performance and feedback.',
        ],
        [
          'Presenting real bottlenecks instead of describing strategic planning step by step shows LXD\'s emphasis on…',
          ['Real-world outcomes', 'Memorisation', 'Longer lectures', 'Fixed content'],
          0,
          'LXD focuses on applying skills to real situations.',
        ],
      ],
    },
    {
      id: 'ild-l8-5',
      title: 'ID and LXD compared: four contrasts and experiential learning',
      summary: 'Process vs content, inductive vs deductive, emotive vs cognitive, resilience vs rigidity.',
      simple:
        'The book compares the two in four ways, and adds one more: LXD builds learning from experience, while traditional instruction usually starts from recall of what you already know.',
      minutes: 9,
      learn: [
        'Explain the book\'s four contrasts between LXD and ID',
        'Describe the experiential learning chain',
      ],
      body: `| Contrast | Learner experience design | Instructional design |
|---|---|---|
| **A. Process vs content** | Process-oriented, learner-centred | Content-oriented: arranging and delivering instruction |
| **B. Inductive vs deductive** | Practical activities first | Theory first, then examples (Cognitive Flexibility Theory is a typical deductive example) |
| **C. Rational-emotive vs cognitive** | Captures emotions and behaviour as well as needs and level | Identifies needs, problems and cognitive level |
| **D. Resilience vs rigidity** | Agile: adjusts to each learner's feedback | Structured; learners adapt to the content |

### Experiential vs recall-based learning

LXD follows this chain:

**Active experimentation → concrete experience → reflection on experience → abstract conceptualisation**

Traditional ID, says the book, mostly starts with **recall** of existing knowledge, presents new content and integrates it. Gagné, Reigeluth, Wittrock and Sweller all begin with recall.

> This is a contrast of emphasis, not a war. Good designers move between both: recall is powerful (retrieval practice), and experience makes learning stick. You will build both into your capstone.`,
      tryIt: {
        title: 'Flip one lesson',
        prompt:
          'Take a lesson you teach deductively (theory, then examples). Rewrite its opening so it starts with an activity and lets learners reach the theory themselves.',
      },
      card: [
        'Process vs content; inductive vs deductive.',
        'Rational-emotive vs cognitive; resilience vs rigidity.',
        'LXD chain: experiment → experience → reflect → conceptualise.',
        'Use both recall and experience.',
      ],
      quiz: [
        [
          'According to the book, which theory is an example of the deductive approach?',
          ['Cognitive Flexibility Theory', 'Kolb\'s cycle', 'Design Thinking', 'Action Learning'],
          0,
          'The book names Cognitive Flexibility Theory as an ideal deductive example.',
        ],
        [
          'In the experiential chain, what comes straight after concrete experience?',
          ['Reflection on experience', 'Abstract conceptualisation', 'Active experimentation', 'Assessment'],
          0,
          'Experiment, experience, reflect, conceptualise.',
        ],
        [
          'LXD\'s "resilience" means…',
          ['It adjusts to learners\' feedback', 'It never changes', 'It ignores feedback', 'It is only for advanced learners'],
          0,
          'LXD designers keep adjusting the learning process from feedback.',
        ],
      ],
    },
  ],
  [
    ['LXD\'s two components are research and…', ['Design', 'Marketing', 'Accounting', 'Assessment only'], 0, 'Research and design.', 'easy'],
    ['WCAG is a standard for…', ['Accessibility', 'Accounting', 'Branding', 'Pricing'], 0, 'Web Content Accessibility Guidelines.', 'easy'],
    ['Who drafts the learning content in an LXD team?', ['The learning content writer', 'The developer', 'The UI writer', 'The learner'], 0, 'The content writer drafts it.', 'easy'],
    ['The book links LXD mainly with which approach?', ['Inductive', 'Deductive', 'Rote', 'Lecture-only'], 0, 'LXD follows the inductive approach.', 'easy'],
    ['Building personas of each learner belongs to which LXD benefit?', ['Learner-centred design', 'Load times', 'Consistency', 'Collaboration'], 0, 'Personas are part of learner-centred design.', 'medium'],
    ['Analysing learner behaviour and engagement metrics to refine the course is…', ['Data-driven design', 'Skimming', 'Spiral sequencing', 'Superordinate subsumption'], 0, 'Data-driven design.', 'medium'],
    ['Keeping colours, fonts and layouts the same throughout is…', ['Consistent design', 'Adaptive learning', 'Problem-based learning', 'Scaffolding'], 0, 'Consistency creates a cohesive experience.', 'medium'],
    ['The book says Gagné, Reigeluth, Wittrock and Sweller advocate learning that starts with…', ['Recall', 'Active experimentation', 'Games', 'Prototypes'], 0, 'They begin with recall of existing knowledge.', 'medium'],
    ['A course team never tests prototypes with learners before launch. Which LXD benefit is missing?', ['Prototyping and testing', 'Consistency', 'Load times', 'Content presentation'], 0, 'Learners should test prototypes before launch.', 'hard'],
    ['Why does this course say the ID-LXD contrast is "emphasis, not a war"?', ['Good designers use both recall and experience', 'ID is obsolete', 'LXD has no methods', 'They are identical'], 0, 'Both have value and are combined.', 'hard'],
  ]
);
