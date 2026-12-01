// Module 2 — The Design Thinking process (book Unit 2, pp. 6-11).
import { dtModule } from './helpers';

export const module2 = dtModule(
  2,
  'The Design Thinking Process',
  'The six phases — empathise, define, ideate, prototype, test, re-engineer — and why they are not a straight line.',
  [
    {
      id: 'dt-l2-1',
      title: 'Phase 1: Empathise with the people you serve',
      summary: 'Listen, observe, build trust, use empathy tools and stay unbiased.',
      simple:
        'Before you solve anyone\'s problem, you must understand it the way they feel it. Listen carefully, spend time where they live or work, earn their trust, and keep your own opinions aside.',
      minutes: 10,
      learn: [
        'Explain why empathy is the cornerstone of Design Thinking',
        'List the five steps to build empathy',
        'Explain why the research must be unbiased',
      ],
      body: `Empathy is the **cornerstone** of Design Thinking. When the team truly feels the users' problems, they develop a strong sense of **responsibility and commitment** to solve them.

### Five steps to empathise

1. **Active listening.** Listen closely and attentively as users share their problems and experiences — **directly from them**, not through someone else. Then reflect on what you heard.
2. **Immersion and observation.** Go into the user's situation. Spend time where the problem actually happens and watch what people do.
3. **Building trust and relationships.** When there is mutual understanding and harmony, users feel safe to share their problems **openly and honestly**.
4. **Using empathy tools.** Four tools help you see the problem from the user's side and understand the reasons behind their thoughts, feelings and behaviour:
   - **Persona creation**
   - **Journey mapping**
   - **Empathy map**
   - **Mind mapping**

   (Each tool is explained in Module 3.)
5. **Unbiased research.** While searching for hidden problems and the root causes of visible ones, keep your **personal bias and prejudice out**.

### Why unbiased research matters
- Your empathy stays **equal for every user**, whatever their background, age, education or habits.
- Your findings stay **objective and neutral** — they show the user's reality, not your assumptions.`,
      diagram: {
        title: 'Five steps to empathy',
        mermaid: `flowchart LR
  A[Listen actively] --> B[Immerse and observe]
  B --> C[Build trust]
  C --> D[Use empathy tools]
  D --> E[Stay unbiased]`,
      },
      tryIt: {
        title: 'Ten-minute listening exercise',
        prompt:
          'Ask a family member about one daily task they find frustrating. Only listen and ask "why?" — do not suggest any solution. Afterwards, write: what they said, what they seemed to feel, and one thing you would not have guessed without asking.',
      },
      mistakes: [
        { mistake: 'Asking a manager or relative what users need instead of asking the users.', fix: 'Listen to the problem directly from the people who live it.' },
        { mistake: 'Feeling more empathy for users who are like you.', fix: 'Unbiased research means the same empathy for every user, whatever their background.' },
      ],
      card: [
        'Empathy builds responsibility and commitment in the team.',
        'Steps: listen, immerse and observe, build trust, use tools, stay unbiased.',
        'Empathy tools: persona, journey map, empathy map, mind map.',
        'Unbiased research keeps findings objective and empathy equal for all users.',
      ],
      quiz: [
        [
          'Why do Design Thinkers listen to problems directly from users?',
          ['To understand the real experience first-hand', 'Because it is faster than reading reports', 'To sell them a product immediately', 'Because experts are not allowed'],
          0,
          'Active listening means hearing the problem directly from the people who experience it.',
        ],
        [
          'What does building trust help users do?',
          ['Share their problems openly and honestly', 'Pay for the product early', 'Avoid the testing stage', 'Design the logo'],
          0,
          'Trust gives users the confidence to express problems with candour.',
        ],
        [
          'Which of these is NOT one of the empathy tools named in this phase?',
          ['SCAMPER', 'Persona creation', 'Journey mapping', 'Empathy map'],
          0,
          'SCAMPER is an ideation technique, not an empathy tool.',
        ],
        [
          'One result of unbiased research is that…',
          ['The findings are objective and neutral', 'Only the team\'s favourite users are studied', 'No notes are taken', 'Users are not observed'],
          0,
          'Removing bias keeps the research objective and empathy equal for all.',
        ],
      ],
    },
    {
      id: 'dt-l2-2',
      title: 'Phase 2: Define the problem',
      summary: 'Turn everything you learned into one clear, human-centred problem statement.',
      simple:
        'After listening, you write down the problem clearly: who is affected, how, why it happens, what life is like now, and what life should be like. This one statement guides everything after it.',
      minutes: 9,
      learn: [
        'Explain what a consolidated problem statement is',
        'List the four features of a good problem statement',
        'Describe the "gap" between the existing and the desired status',
      ],
      body: `After the empathy research, the team **collects all the problems** — primary, secondary and tertiary — together with their **root causes**, and writes **one consolidated problem statement**.

### Four features of a good problem statement

**1. Human-centred.** It clearly shows **how the people** are being affected by the problems — not just what is broken.

**2. Specific.** Every problem is named, with its **cause and effect**, and the statement shows how one problem is **connected to others**.

**3. Logically justified.** It covers the users' **needs** and gives the **reason** each need matters.

**4. Gap identification and gap analysis.** It shows two pictures:
- the **existing status** — how users live now, with unmet needs and problems;
- the **desired status** — how life looks when the problems are solved and the needs are met.

It also explains **why the gap exists** and why it may be **getting wider**.

> A problem statement is the bridge between understanding (Phase 1) and creativity (Phase 3). If it is vague, every idea after it will be vague too.`,
      diagram: {
        title: 'The gap a problem statement describes',
        mermaid: `flowchart LR
  E["Existing status<br/>needs unmet, problems present"] -- "the gap<br/>(why it exists, why it grows)" --> D["Desired status<br/>problems solved, needs met"]`,
      },
      tryIt: {
        title: 'Write a gap-based problem statement',
        prompt:
          'Pick one group (for example: senior citizens visiting a government hospital). Write: (1) existing status in two lines, (2) desired status in two lines, (3) two reasons the gap exists. Then join it into one human-centred problem statement.',
      },
      mistakes: [
        { mistake: 'Writing the solution inside the problem statement ("We need an app that…").', fix: 'Describe people, problems, causes and the gap — leave solutions for ideation.' },
        { mistake: 'Listing problems with no causes.', fix: 'Specify the cause and effect of each problem and how problems connect.' },
      ],
      card: [
        'Collect primary, secondary and tertiary problems with their root causes.',
        'A good statement is human-centred, specific, logically justified and shows the gap.',
        'Gap = existing status vs desired status, plus why the gap exists and widens.',
        'The problem statement guides every idea that follows.',
      ],
      quiz: [
        [
          'What does "gap analysis" compare in a problem statement?',
          ['The existing status and the desired status of users', 'Two competitors\' prices', 'The team\'s budget and salary', 'The first and the last prototype'],
          0,
          'The gap is between how users live now and how they would live with the problem solved.',
        ],
        [
          'A problem statement that clearly shows how people are affected is…',
          ['Human-centred', 'Technical', 'Divergent', 'Low-fidelity'],
          0,
          'Human-centred statements portray how the target beneficiaries are affected.',
        ],
        [
          'Which belongs in a good problem statement?',
          ['The cause and effect of each problem', 'The final product name', 'The advertising slogan', 'The prototype price'],
          0,
          'Specification includes the cause and effect of each problem.',
        ],
      ],
    },
    {
      id: 'dt-l2-3',
      title: 'Phases 3 and 4: Ideate, then prototype',
      summary: 'Generate many ideas, choose by elimination or synthesis, and make the idea tangible.',
      simple:
        'Now you think of many ways to solve the problem, then either pick the best one or combine the best parts of several. Then you make a simple model of it — a sketch or a small working sample.',
      minutes: 10,
      learn: [
        'Name five idea-generation techniques',
        'Explain the elimination method and the synthesis method',
        'Tell the difference between low-fidelity and high-fidelity prototypes',
      ],
      body: `### Phase 3: Ideation
The team generates **many innovative ideas** to solve the problems in the problem statement. Common techniques (taught in detail in Module 5):
- **Brainstorming**
- **SCAMPER**
- **Quality circle**
- **Mind mapping**
- **Six Thinking Hats**

Then the team must choose. There are two ways:

| Method | How it works |
|---|---|
| **Elimination method** | Compare all the ideas and select the **single most cost-effective** idea. |
| **Synthesis method** | Take the **most valuable part** of each idea and **combine** those parts into one consolidated idea. |

### Phase 4: Prototyping — bringing the idea to life
The selected idea is turned into a **prototype**: a picture or a small, concrete version of the final product.

| Low-fidelity prototype | High-fidelity prototype |
|---|---|
| Sketches, drawings, visual representations | A miniature working version of the end product |
| Not interactive | Users can interact with it or actually use it |
| Shows outer look, composition, or a service's flow chart | Focuses on **core functionality** |
| Conceptual | Gives users **concrete experience** |`,
      example: {
        title: 'Phases can overlap',
        text: 'The book notes that a practitioner may come up with one idea and immediately sketch a low-fidelity prototype of it, so the idea is remembered better. Ideation and prototyping can happen side by side.',
      },
      tryIt: {
        title: 'Elimination vs synthesis',
        prompt:
          'Three ideas to reduce queues at a clinic: (a) online tokens, (b) a volunteer helper at the gate, (c) separate counters for old patients. Choose once by elimination (one idea) and once by synthesis (combine parts). Which result would older patients prefer, and why?',
      },
      card: [
        'Ideation techniques: brainstorming, SCAMPER, quality circle, mind mapping, Six Thinking Hats.',
        'Elimination: pick the one most cost-effective idea.',
        'Synthesis: combine the most valuable parts of several ideas.',
        'Low-fidelity = sketch, not interactive. High-fidelity = working sample users can use.',
      ],
      quiz: [
        [
          'Combining the most valuable parts of several ideas is called the…',
          ['Synthesis method', 'Elimination method', 'Testing method', 'Persona method'],
          0,
          'Synthesis extracts and combines the best part of each idea.',
        ],
        [
          'Which prototype can users actually use and interact with?',
          ['High-fidelity prototype', 'Low-fidelity prototype', 'Problem statement', 'Empathy map'],
          0,
          'High-fidelity prototypes are miniature working versions focused on core functionality.',
        ],
        [
          'A paper sketch of a new mobile app screen is a…',
          ['Low-fidelity prototype', 'High-fidelity prototype', 'Final product', 'Brand position'],
          0,
          'Sketches and drawings are low-fidelity: visual and not interactive.',
        ],
      ],
    },
    {
      id: 'dt-l2-4',
      title: 'Phases 5 and 6: Test, re-engineer — and why it is not a straight line',
      summary: 'What users test, how feedback reshapes the product, and moving back and forth between phases.',
      simple:
        'Real users try the prototype and tell you what they like, whether it fits their culture, whether it is easy, whether it works. You add their suggestions and try again. You can go back to any earlier step whenever you need to.',
      minutes: 9,
      learn: [
        'List the five testing parameters',
        'Explain what happens in re-engineering',
        'Explain why the process is iterative, not linear',
      ],
      body: `### Phase 5: Testing
The prototype is tested by a **reliable and valid sample of end users** — real people who represent the users. They check:

1. **Likings and preferences** — do they like it?
2. **Cultural compatibility** — does it fit their social and cultural background?
3. **User-friendliness** — is it easy to use?
4. **Functional effectiveness** — does it solve the problem?
5. **Technical usability** — does it work properly as a technical product?

### Phase 6: Re-engineering
The features **suggested by end users are built into the prototype**, shaping the final product or service so that it truly meets their needs and removes their problems.

### Not a straight line
Design Thinking is **non-linear and iterative**. There are no sealed compartments between the phases:
- You can move **forward** to the next phase.
- You can move **back** to an earlier phase — for example, testing may reveal a problem you never heard about, sending you back to empathise.
- Two neighbouring phases can even run **at the same time**.

Some practitioners finish one phase before starting the next; others work on two adjoining phases together. Both are fine — what matters is the user's satisfaction.`,
      diagram: {
        title: 'Six phases, with loops back',
        mermaid: `flowchart LR
  E[1 Empathise] --> D[2 Define]
  D --> I[3 Ideate]
  I --> P[4 Prototype]
  P --> T[5 Test]
  T --> R[6 Re-engineer]
  T -. new problem found .-> E
  T -. idea fails .-> I
  R -. test again .-> T`,
      },
      tryIt: {
        title: 'Plan a test',
        prompt:
          'You made a large-button TV remote for elderly users. Write one question you would ask testers for each of the five parameters (likings, cultural fit, user-friendliness, effectiveness, technical usability).',
      },
      mistakes: [
        { mistake: 'Testing with friends and colleagues instead of real users.', fix: 'Use a reliable, valid sample of actual end users.' },
        { mistake: 'Treating the six phases as one-way steps.', fix: 'Go back to any earlier phase whenever testing shows you need to.' },
      ],
      card: [
        'Testing parameters: likings, cultural fit, user-friendliness, effectiveness, technical usability.',
        'Re-engineering builds users\' suggestions into the product.',
        'The process is iterative: forward, backward, or two phases together.',
        'The six phases: empathise, define, ideate, prototype, test, re-engineer.',
      ],
      quiz: [
        [
          'Who should test a prototype?',
          ['A reliable and valid sample of end users', 'Only the design team', 'Only the company owner', 'Random people who will never use it'],
          0,
          'Testing must be done by a sample that truly represents the end users.',
        ],
        [
          'Checking whether a prototype suits users\' social background tests…',
          ['Cultural compatibility', 'Technical usability', 'Brand equity', 'Divergent thinking'],
          0,
          'Cultural compatibility checks fit with the users\' sociocultural background.',
        ],
        [
          'Why is Design Thinking called non-linear?',
          ['Teams can move back to earlier phases or run phases together', 'It has no phases at all', 'It always ends after testing', 'It skips empathy'],
          0,
          'Phases are not compartmentalised; there is forward and reverse flow.',
        ],
      ],
    },
  ],
  [
    ['What is the first phase of Design Thinking?', ['Empathise', 'Ideate', 'Test', 'Prototype'], 0, 'Everything begins with empathy for the users.', 'easy'],
    ['Persona creation, journey mapping, empathy maps and mind maps are used to…', ['See problems from the user\'s perspective', 'Set the product price', 'Write the advertisement', 'Choose the factory location'], 0, 'They help perceive users\' thoughts, feelings and behaviour.', 'easy'],
    ['Which feature of a problem statement shows existing vs desired status?', ['Gap identification and gap analysis', 'Human-centred', 'Specification', 'Logical rationalisation'], 0, 'Gap analysis contrasts the two statuses.', 'medium'],
    ['Selecting the single most cost-effective idea is the…', ['Elimination method', 'Synthesis method', 'Persona method', 'Agile sprint'], 0, 'Elimination compares and picks one idea.', 'easy'],
    ['Which is a low-fidelity prototype?', ['A drawing of the product', 'A working miniature users can operate', 'The final mass-produced product', 'A sales report'], 0, 'Drawings and sketches are low-fidelity.', 'easy'],
    ['Which is NOT a testing parameter in the book?', ['Advertising reach', 'User-friendliness', 'Functional effectiveness', 'Cultural compatibility'], 0, 'Advertising reach is not among the five parameters.', 'medium'],
    ['In re-engineering, the team…', ['Builds users\' suggested features into the prototype', 'Stops talking to users', 'Starts a new unrelated project', 'Only changes the price'], 0, 'Users\' suggestions shape the final product.', 'medium'],
    ['Testing reveals a problem nobody mentioned before. What should the team do?', ['Go back to empathise and learn about it', 'Ignore it and launch', 'Delete the problem statement', 'Change only the colour'], 0, 'The process is iterative; you can return to empathy.', 'hard'],
    ['Why must empathy research be unbiased?', ['So findings are objective and empathy is equal for all users', 'So it can be finished faster', 'So users do not need to be met', 'So only experts are interviewed'], 0, 'Unbiased research gives objective, neutral findings.', 'medium'],
    ['Problems in the statement are classified as primary, secondary and…', ['Tertiary', 'Financial', 'Personal', 'Technical'], 0, 'The book names primary, secondary and tertiary problems.', 'hard'],
  ]
);
