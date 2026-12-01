// Module 1 — Design Thinking: the big idea (book Unit 1, pp. 1-5).
import { dtModule } from './helpers';

export const module1 = dtModule(
  1,
  'What Design Thinking Is',
  'The idea, its five principles, the two ways of thinking it uses, and why organisations rely on it.',
  [
    {
      id: 'dt-l1-1',
      title: 'Design Thinking in one idea: people first',
      summary: 'What Design Thinking means and what makes it different.',
      simple:
        'Design Thinking is a way of solving problems by first understanding the people who have the problem. You listen to them, feel what they feel, then build something that truly helps them.',
      minutes: 9,
      learn: [
        'Say what Design Thinking is in one sentence',
        'Name the three things a good solution must balance',
        'Explain why Design Thinking uses both creative and critical thinking',
      ],
      body: `### Starting with people, not with products

Most problem-solving starts with a question like *"What can we make?"* Design Thinking starts with a different question: ***"Who are we helping, and what do they really need?"***

**Tim Brown**, one of the best-known voices in Design Thinking and head of the design company **IDEO**, describes it as:

> A **human-centred** approach that brings together **the needs of people**, **the possibilities of technology**, and **the requirements for business success**.

So a good Design Thinking solution must do three things at the same time:

| It must be… | Question to ask |
|---|---|
| **Desirable** | Do people actually need and want it? |
| **Feasible** | Can we build it with the technology we have? |
| **Viable** | Can it survive as a business or a programme? |

### What makes Design Thinking special

- **It is outcome-oriented.** It is used to solve complex, messy problems in organisations — not just to make things look nice.
- **It creates human-centred products and services** that meet the needs and reduce the problems of the **end users** (the people who will actually use the solution).
- **It is built on deep empathy.** You try to see and feel the problem the way the user does.
- **It uses two kinds of thinking together:**
  - **Critical thinking** — to study the user's problem carefully and rationally, and find its real causes.
  - **Creative thinking** — to imagine new solutions that nobody has tried yet.

> **Design Thinking = empathy + analysis + creativity, aimed at a real person's real problem.**`,
      diagram: {
        title: 'A good solution sits where all three meet',
        mermaid: `flowchart LR
  P["People<br/>(what users need)"] --> S(("Human-centred<br/>solution"))
  T["Technology<br/>(what is possible)"] --> S
  B["Business<br/>(what is sustainable)"] --> S`,
      },
      example: {
        title: 'How the authors put it',
        text: 'The book describes Design Thinking as the only strategic method that **begins with intense empathy** for the target audience and deep concern for their needs and problems — and only then moves to ideas, prototypes and products.',
      },
      tryIt: {
        title: 'Spot the user',
        prompt:
          'Think of one everyday product you use (a bus ticket app, a water bottle, a ration card process). Write down: (1) who the end user is, (2) one problem that user still has with it, (3) whether that problem is about desirability, feasibility or viability.',
      },
      card: [
        'Design Thinking is a human-centred way to solve problems.',
        'Good solutions balance people (desirable), technology (feasible) and business (viable).',
        'It combines critical thinking (understand the problem) with creative thinking (invent the solution).',
        'Everything starts with empathy for the end user.',
      ],
      quiz: [
        [
          'According to Tim Brown, Design Thinking integrates the needs of people, the possibilities of technology and…',
          ['The requirements for business success', 'The opinions of senior managers', 'The latest design trends', 'Government regulations only'],
          0,
          'Tim Brown names three elements: people\'s needs, technology\'s possibilities and the requirements for business success.',
        ],
        [
          'Who is at the centre of every Design Thinking effort?',
          ['The end user', 'The company\'s investors', 'The design team leader', 'The competitor'],
          0,
          'Design Thinking is human-centred: the end user who will use the solution is always at the core.',
        ],
        [
          'Why does a Design Thinker use critical thinking?',
          ['To analyse the user\'s problem rationally and find its real causes', 'To criticise other people\'s ideas', 'To avoid talking to users', 'To decide the product colour'],
          0,
          'Critical thinking is used for an in-depth, rational analysis of the problems in the user\'s life.',
        ],
        [
          'A solution people want but cannot be built with today\'s technology fails which test?',
          ['Feasibility', 'Desirability', 'Empathy', 'Viability'],
          0,
          'Feasibility asks whether the solution can actually be built with the technology available.',
        ],
      ],
    },
    {
      id: 'dt-l1-2',
      title: 'The five principles of Design Thinking',
      summary: 'User-centricity, collaboration, ideation, experimentation and an agile approach.',
      simple:
        'Design Thinking follows five simple rules: keep the user at the centre, work together, come up with fresh ideas, test and improve again and again, and learn from feedback before you build big.',
      minutes: 10,
      learn: [
        'Name and explain the five principles of Design Thinking',
        'Explain why testing with users happens before mass production',
        'Describe what "iteration" means in practice',
      ],
      body: `### 1. User-centricity
Design Thinkers spend most of their effort **understanding the needs and problems of end users**. The users are kept at the core of every decision — the whole effort exists to meet their needs and reduce their problems.

### 2. Collaboration
Design Thinkers do not work alone. They **co-create** solutions together with:
- **subject-matter experts** (people who know the technology or the field), and
- **the end users themselves**.

When users help design the solution, it fits their life much better.

### 3. Ideation
A core part of Design Thinking is producing **original, never-tried-before ideas** that can become solutions. It encourages fresh thinking rather than copying an idea that worked somewhere else. Because the problem is seen **through the user's eyes**, the ideas are customised to that exact problem.

### 4. Experimentation and reiteration
The best ideas are turned into simple **prototypes** (sample versions) and **tested by the end users**. If users find problems with:
- how easy it is to use (**user-friendliness**),
- how well it works (**functionality**), or
- whether it suits their culture and way of life (**socio-cultural fit**),

…the team improves the prototype **again and again** until users are fully satisfied. This repeating loop is called **iteration**.

### 5. An agile approach
Before building the final product, the team:
1. builds prototypes,
2. gets them tested by users,
3. collects feedback on their structure and features,
4. re-engineers them until users are satisfied.

Because of this, **mistakes are fixed early** — before the product is made in large numbers and sold. That saves money, time and reputation.`,
      diagram: {
        title: 'The test-and-improve loop',
        mermaid: `flowchart LR
  I[Idea] --> P[Prototype]
  P --> T[Test with users]
  T --> F{Users satisfied?}
  F -- No --> R[Improve the prototype]
  R --> T
  F -- Yes --> L[Build and launch]`,
      },
      tryIt: {
        title: 'Find the principle',
        prompt:
          'A team designing a new school bag asks five students to carry a cardboard model for a day, then changes the strap design based on their complaints, then tests it again. Which two principles are they using? Write one sentence for each.',
        hint: 'Look for "tested by users" and "changed it again".',
      },
      mistakes: [
        { mistake: 'Thinking one round of testing is enough.', fix: 'Design Thinking keeps improving the prototype until users are fully satisfied — often several rounds.' },
        { mistake: 'Copying a solution that worked for a different group of users.', fix: 'Ideas are built from this user\'s own problem, so they are customised, not copied.' },
      ],
      card: [
        'User-centricity: users are at the core of every decision.',
        'Collaboration: co-create with experts and with users.',
        'Ideation: original ideas, seen through the user\'s eyes.',
        'Experimentation and reiteration: prototype, test, improve, repeat.',
        'Agile approach: fix problems before large-scale production.',
      ],
      quiz: [
        [
          'Which principle means improving a prototype again and again until users are satisfied?',
          ['Experimentation and reiteration', 'Collaboration', 'User-centricity', 'Branding'],
          0,
          'Reiteration means repeating the test-and-improve loop until the end users are completely satisfied.',
        ],
        [
          'With whom do Design Thinkers co-create solutions?',
          ['Subject-matter experts and end users', 'Only the marketing team', 'Only senior management', 'Only competitors'],
          0,
          'Collaboration in Design Thinking means working with both experts and the end users.',
        ],
        [
          'What is the main benefit of testing prototypes before mass production?',
          ['Problems are fixed early, reducing financial loss and risk', 'The product looks more colourful', 'It avoids talking to users', 'It makes the product more expensive'],
          0,
          'The agile approach allows corrective action before large-scale production and sale.',
        ],
        [
          'A user says a prototype is hard to use. Which kind of problem is this?',
          ['User-friendliness', 'Socio-cultural fit', 'Brand positioning', 'Pricing'],
          0,
          'Difficulty in using a prototype is a user-friendliness problem.',
        ],
      ],
    },
    {
      id: 'dt-l1-3',
      title: 'Divergent and convergent thinking',
      summary: 'Open up to many problems and ideas, then narrow down to the best one.',
      simple:
        'First you open your mind wide and collect many problems and many ideas. Then you narrow down: join the problems into one clear statement and pick the best, cheapest idea that really works.',
      minutes: 9,
      learn: [
        'Explain divergent thinking and convergent thinking',
        'Show where each one is used in Design Thinking',
        'Describe how an "integrated idea" is formed',
      ],
      body: `Design Thinking moves between two kinds of thinking, like breathing **out** and **in**.

### Divergent thinking — opening up
Divergent thinking **spreads out** to see more. Design Thinkers use it to:
- see how **one problem in a user's life leads to many other related problems**, and
- **generate a wide bouquet of creative ideas** for solving them.

At this stage, quantity matters. No idea is rejected too early.

### Convergent thinking — narrowing down
Convergent thinking **pulls together** to decide. Design Thinkers use it to:
1. **Collect all the problems** the users face and write one **consolidated problem statement**.
2. **Compare the ideas** with each other.
3. **Select the most effective ideas.**
4. **Extract the essence** (the strongest part) of each selected idea.
5. **Combine** those strong parts into one **integrated idea** that solves the problem in the **most cost-effective** way.

> Divergent thinking gives you **options**. Convergent thinking gives you a **decision**. You need both.`,
      diagram: {
        title: 'Open up, then narrow down',
        mermaid: `flowchart LR
  A[One user problem] --> D1[Many related problems]
  D1 --> C1[One consolidated<br/>problem statement]
  C1 --> D2[Many creative ideas]
  D2 --> C2[One integrated,<br/>cost-effective idea]
  classDef div fill:#fde68a,stroke:#b45309;
  classDef con fill:#bfdbfe,stroke:#1d4ed8;
  class D1,D2 div;
  class C1,C2 con;`,
      },
      tryIt: {
        title: 'Diverge, then converge',
        prompt:
          'Problem: elderly people in your colony find it hard to pay electricity bills online. (1) Diverge: list 5 related problems they might face. (2) Converge: write ONE sentence that combines them into a problem statement. (3) Diverge: list 5 ideas. (4) Converge: pick the best parts of 2 ideas and combine them into one.',
      },
      mistakes: [
        { mistake: 'Judging and rejecting ideas while still brainstorming.', fix: 'Keep divergence open; compare and choose only in the convergent step.' },
        { mistake: 'Picking the single "best" idea and throwing the rest away.', fix: 'Extract the essence of several good ideas and combine them into an integrated idea.' },
      ],
      card: [
        'Divergent thinking opens up: many problems, many ideas.',
        'Convergent thinking narrows down: one problem statement, one integrated idea.',
        'The integrated idea combines the best parts of the strongest ideas.',
        'The final choice should be the most cost-effective way to solve the user\'s problem.',
      ],
      quiz: [
        [
          'Generating a wide range of creative ideas is an example of…',
          ['Divergent thinking', 'Convergent thinking', 'Reverse engineering', 'Brand repositioning'],
          0,
          'Divergent thinking opens up to many possibilities, including many ideas.',
        ],
        [
          'Writing one consolidated problem statement from many user problems is…',
          ['Convergent thinking', 'Divergent thinking', 'Prototyping', 'Marketing'],
          0,
          'Convergent thinking collects many problems into one clear statement.',
        ],
        [
          'What is an "integrated idea"?',
          [
            'A combination of the best parts of the most effective ideas',
            'The first idea anyone suggests',
            'An idea copied from a competitor',
            'An idea chosen by vote without comparison',
          ],
          0,
          'The essence of the selected ideas is synthesised into one integrated, cost-effective idea.',
        ],
      ],
    },
    {
      id: 'dt-l1-4',
      title: 'Why organisations use Design Thinking',
      summary: 'Six benefits — from real problem discovery to keeping a product alive.',
      simple:
        'Design Thinking helps you find the real problem, focus on it, create better ideas with others, test before spending big money, keep improving, and keep a product useful for years.',
      minutes: 9,
      learn: [
        'List the six benefits of Design Thinking described in the book',
        'Explain how prototype testing reduces risk',
        'Explain product re-engineering and brand repositioning in one line each',
      ],
      body: `The book lists six benefits that come from following the Design Thinking path.

**1. Finding the real problem through empathy.** Because Design Thinkers feel for the people they serve, they are motivated to dig out the **genuine causes** of both the visible and the hidden problems, using careful, empathy-driven research.

**2. A consolidated problem statement.** Writing one clear problem statement lets the team **focus** on exactly that problem and create ideas **customised** to it.

**3. Creative ideas through collaboration.** Working with technical experts *and* users brings in many different ideas, and keeps users engaged in mind, behaviour and feeling. Participation and co-creation make people care about the solution.

**4. Prototype development and testing.** Rough ideas are turned into **tangible prototypes** and tested by users to check:
- **technical feasibility** — does it work?
- **user-friendliness** — is it easy to use?
- **functional effectiveness** — does it solve the problem?

This happens **before** commercial production, so it **reduces the risk** of the product being rejected, of financial loss and of damage to reputation.

**5. Re-engineering again and again.** The team keeps improving prototypes until the users are satisfied.

**6. Keeping the product alive.** Even after launch — across the whole **product life cycle** — Design Thinkers keep listening to customers and use two strategies:
- **Product re-engineering** — making valuable changes to the product itself.
- **Brand repositioning** — changing how the brand is presented so customers see that it now meets their expectations.`,
      tryIt: {
        title: 'Benefit hunt',
        prompt:
          'Think of a product or service that was improved after people complained (for example a railway app, a bank form, a packaged food). Which of the six benefits does that improvement show? Explain in two lines.',
      },
      card: [
        'Empathy reveals the real, root causes of problems.',
        'A consolidated problem statement keeps the team focused.',
        'Collaboration produces more and better ideas and engages users.',
        'Testing prototypes early reduces rejection, financial loss and reputational damage.',
        'Re-engineering and brand repositioning keep a product relevant through its life cycle.',
      ],
      quiz: [
        [
          'Testing a prototype checks technical feasibility, functional effectiveness and…',
          ['User-friendliness', 'Share price', 'Advertising budget', 'Office location'],
          0,
          'Testing checks whether it works, whether it solves the problem, and whether it is easy to use.',
        ],
        [
          'Changing how a brand is presented so customers feel it now meets their expectations is called…',
          ['Brand repositioning', 'Product re-engineering', 'Ideation', 'Empathy mapping'],
          0,
          'Brand repositioning changes the brand\'s perceived position in customers\' minds.',
        ],
        [
          'When does Design Thinking keep listening to customers?',
          ['Throughout the whole product life cycle, even after launch', 'Only before the first prototype', 'Only on launch day', 'Never after the design is final'],
          0,
          'The book stresses gauging customer experience throughout the product life cycle.',
        ],
      ],
    },
  ],
  [
    ['Design Thinking is best described as…', ['A human-centred approach to problem-solving', 'A drawing technique for artists', 'A cost-cutting method', 'A type of software'], 0, 'It is a human-centred problem-solving approach.', 'easy'],
    ['Which is NOT one of the three elements in Tim Brown\'s definition?', ['Political approval', 'Needs of people', 'Possibilities of technology', 'Requirements for business success'], 0, 'The three elements are people, technology and business.', 'easy'],
    ['Deep empathy towards the end user is used mainly to…', ['Perceive the user\'s real needs and problems', 'Sell more advertising', 'Reduce the team size', 'Skip the testing stage'], 0, 'Empathy helps the team perceive what users truly need.', 'easy'],
    ['Combining the best parts of several selected ideas into one solution is part of…', ['Convergent thinking', 'Divergent thinking', 'Brand repositioning', 'Market research only'], 0, 'Synthesis into an integrated idea is convergent.', 'medium'],
    ['Seeing how one problem leads to many related problems is…', ['Divergent thinking', 'Convergent thinking', 'Prototyping', 'Re-engineering'], 0, 'Divergent thinking opens up to related problems.', 'medium'],
    ['Why is the agile approach in Design Thinking valuable?', ['Corrections are made before large-scale production', 'It removes the need for users', 'It guarantees the lowest price', 'It avoids collaboration'], 0, 'Feedback is acted on before commercial production.', 'medium'],
    ['A team co-creates a solution with doctors and patients. Which principle is this?', ['Collaboration', 'Ideation only', 'Brand positioning', 'Frugal engineering'], 0, 'Working with experts and users is collaboration.', 'easy'],
    ['Product re-engineering means…', ['Making valuable changes to the structure of the product', 'Changing only the advertisement', 'Stopping production', 'Copying a competitor\'s product'], 0, 'Re-engineering changes the product itself.', 'medium'],
    ['Which benefit is directly linked to writing a consolidated problem statement?', ['The team can focus and create customised ideas', 'The product becomes cheaper automatically', 'Users no longer need to be consulted', 'Prototypes are no longer needed'], 0, 'The statement focuses the team and guides customised ideas.', 'hard'],
    ['A prototype works well but clashes with how a community lives. What failed?', ['Socio-cultural compatibility', 'Technical feasibility', 'Divergent thinking', 'Viability'], 0, 'The book lists socio-cultural compatibility as one aspect tested with users.', 'hard'],
  ]
);
