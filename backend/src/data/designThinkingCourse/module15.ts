// Module 15 — Design Thinking for cognitive proficiency and socio-emotional competency (book Unit 15, pp. 127-134).
import { dtModule } from './helpers';

export const module15 = dtModule(
  15,
  'Growing Thinking Skills and Emotional Skills',
  'Using Anderson & Krathwohl\'s six cognitive levels to move learners up one step at a time — and Design Thinking as a way to build empathy, communication and collaboration.',
  [
    {
      id: 'dt-l15-1',
      title: 'Six levels of thinking',
      summary: 'Anderson & Krathwohl\'s cognitive taxonomy: remember, understand, apply, analyse, evaluate, create.',
      simple:
        'Thinking has six steps, from easy to hard: remember it, understand it, use it, compare and break it down, judge it, and finally create something new. A good teacher finds which step a learner is on and helps them climb one more.',
      minutes: 8,
      learn: ['Name the six levels of the cognitive taxonomy in order', 'Describe what a learner can do at each level'],
      body: `**L. W. Anderson and D. R. Krathwohl** describe **six levels of cognitive proficiency**, from lowest to highest:

| Level | A learner at this level can… |
|---|---|
| 1. **Remembering** | recall the basic facts of a concept. |
| 2. **Understanding** | comprehend the finer points of the concept. |
| 3. **Applying** | use the essence of the concept in a practical situation. |
| 4. **Analysing** | compare it with similar concepts and break it down. |
| 5. **Evaluating** | judge concepts for their effectiveness. |
| 6. **Creating** | create an innovative new concept or model. |

The Design Thinking facilitator first finds each learner's **entry behaviour** (the level they are at now) through **empathetic interaction**, then designs interventions to move them **one level up**.`,
      diagram: {
        title: 'Climbing the levels',
        mermaid: `flowchart BT
  R[1 Remembering] --> U[2 Understanding] --> Ap[3 Applying] --> An[4 Analysing] --> E[5 Evaluating] --> C[6 Creating]`,
      },
      card: [
        'Remember → Understand → Apply → Analyse → Evaluate → Create.',
        'Find the learner\'s entry behaviour first.',
        'Design interventions to move one level up at a time.',
      ],
      quiz: [
        [
          'What is the highest level of the Anderson & Krathwohl taxonomy?',
          ['Creating', 'Evaluating', 'Remembering', 'Applying'],
          0,
          'Creating an innovative paradigm is the top level.',
        ],
        [
          'A learner who can use a concept in a real situation is at…',
          ['Applying', 'Remembering', 'Creating', 'Understanding'],
          0,
          'Applying means using the concept practically.',
        ],
      ],
    },
    {
      id: 'dt-l15-2',
      title: 'Moving learners up, one level at a time',
      summary: 'Interventions the book recommends for each step of the climb.',
      simple:
        'For each step there are ways to help: examples and discussion to understand, hand-holding and praise to apply, comparing theories to analyse, rating against a standard to judge, and SCAMPER to create.',
      minutes: 12,
      learn: ['Choose an intervention for each level transition', 'Apply SCAMPER to a learning method'],
      body: `| If the learner can… but not… | Interventions from the book |
|---|---|
| **remember → understand** | Many relevant **examples**; **demonstrative role plays**; **document and narrate** to others; write **summaries**; **peer-discussion groups** for complex parts; **repetition** in different contexts; **associate** new information with what they already know. |
| **understand → apply** | Build the needed skills; build **self-confidence**; **motivate** them to try; **guided instruction and hand-holding** during practice; **appreciate** their efforts. |
| **apply → analyse** | Show **five theories or models**, ask them to find **common and uncommon features** and sort them into two categories. Or give an **integrated learning system** and ask them to identify the **learning styles** in it — and their own preferred style. |
| **analyse → evaluate** | Have them deliver **three vocational skills** to rural youth through one digital platform, then later judge **which skill generated the most livelihood**. Or give a reliable **standard operating procedure (SOP)**, show five people performing it, and ask them to **rate** each against the SOP. |
| **evaluate → create** | Give a real **problem**, generate ideas, choose the most **cost-effective** one from the beneficiaries' view, and draw it as a **flowchart or mind map**. Or apply **SCAMPER** to an existing method (below). |`,
      example: {
        title: 'SCAMPER on a gamified learning app for primary schools',
        text: `Learners are given a **gamified learning app** for primary-school children and asked to write ideas to:
- **Substitute** the current learning method with another effective one;
- **Combine** it with another suitable method;
- **Adjust** it to suit many schools, whatever their children's backgrounds;
- **Modify** it for the revised primary curriculum;
- **Put it to other uses** — e.g. also building **emotional intelligence**;
- **Eliminate** what is unnecessary to make it more exciting;
- **Reverse** it for **high-school** students with greater cognitive maturity.`,
      },
      tryIt: {
        title: 'Plan one climb',
        prompt: 'Pick a skill you teach or know (cooking, using a spreadsheet). Describe a learner stuck at "understanding" and write two activities to move them to "applying".',
      },
      card: [
        'Understand: examples, role play, narrate, summarise, peer discussion, repetition, association.',
        'Apply: skills + confidence + motivation + hand-holding + appreciation.',
        'Analyse: compare models; find common and uncommon features.',
        'Evaluate: rate against outcomes or an SOP. Create: ideate and use SCAMPER.',
      ],
      quiz: [
        [
          'Which intervention helps learners move from applying to analysing?',
          ['Comparing five models to find common and uncommon features', 'Memorising definitions', 'Watching a video once', 'Taking a break'],
          0,
          'Classification of features builds analytical competency.',
        ],
        [
          'Rating five people\'s performance against an SOP builds…',
          ['Evaluative competency', 'Remembering', 'Understanding', 'Physical skill only'],
          0,
          'Comparing against a standard is evaluation.',
        ],
        [
          'Which tool does the book use to build creative competency with a learning app?',
          ['SCAMPER', 'ARCS', 'AIDA', 'SWOT'],
          0,
          'SCAMPER is applied to the gamified learning app.',
        ],
      ],
    },
    {
      id: 'dt-l15-3',
      title: 'Design Thinking as a way of learning',
      summary: 'Using the Design Thinking process itself to build empathy, communication, relationships and collaboration.',
      simple:
        'When students actually do a Design Thinking project, they practise feeling for others, talking clearly, building relationships and working as a team. They learn by doing, and that builds both thinking and emotional skills.',
      minutes: 9,
      learn: ['Explain Design Thinking as an inductive pedagogy', 'Link each socio-emotional competency to a Design Thinking activity'],
      body: `Design Thinking practitioners **use** emotional and social competencies all the time. So if Design Thinking is used as an **inductive pedagogy** — learning by doing a real project — learners **build** those same competencies:

| Competency | Practitioners use it when… | Learners build it when… |
|---|---|---|
| **Empathy** | they empathise with beneficiaries to find problems and root causes. | they empathise with a specific target audience to identify its problems. |
| **Effective communication** | they talk with beneficiaries, team members, experts and local influencers. | they interact with primary and associate target audiences. |
| **Relationship development** | they build and keep relationships with beneficiaries and stakeholders. | they maintain relationships across the project. |
| **Collaboration** | they co-create with experts and beneficiaries. | they work with the target audience and stakeholders in every phase. |

### The inference
Doing each Design Thinking task gives learners **experiential learning** — through **active experimentation and concrete experience**. Experiential learning, in turn, builds both **cognitive** and **emotional** competencies.`,
      tryIt: {
        title: 'A mini project',
        prompt: 'With one friend, spend 30 minutes on a tiny Design Thinking project: interview one shopkeeper about a daily problem, define it, and suggest two ideas. Afterwards, list which of the four competencies you used.',
      },
      card: [
        'Inductive pedagogy = learning by doing a real Design Thinking project.',
        'It builds empathy, communication, relationships and collaboration.',
        'Experiential learning: active experimentation + concrete experience.',
        'Experiential learning builds cognitive and emotional competencies.',
      ],
      quiz: [
        [
          'Using Design Thinking as an inductive pedagogy means…',
          ['Learning by doing real Design Thinking tasks', 'Reading only theory', 'Watching lectures', 'Memorising definitions'],
          0,
          'Learners learn skills by executing tasks in each phase.',
        ],
        [
          'Experiential learning happens through active experimentation and…',
          ['Concrete experience', 'Passive listening', 'Copying notes', 'Exams only'],
          0,
          'The book names active experimentation and concrete experience.',
        ],
      ],
    },
  ],
  [
    ['Who proposed the cognitive taxonomy used in this module?', ['L. W. Anderson and D. R. Krathwohl', 'Tim Brown', 'Philip Kotler', 'Edward de Bono'], 0, 'Anderson & Krathwohl.', 'easy'],
    ['Which is the lowest cognitive level?', ['Remembering', 'Creating', 'Analysing', 'Evaluating'], 0, 'Remembering is level 1.', 'easy'],
    ['"Entry behaviour" means…', ['The level a learner is at before the intervention', 'How a learner enters the room', 'The admission fee', 'The final grade'], 0, 'The identified starting level.', 'medium'],
    ['Associating new information with known items helps learners…', ['Understand', 'Create', 'Evaluate', 'Analyse'], 0, 'It is a strategy for comprehension.', 'medium'],
    ['Appreciating learners\' efforts during practice supports which step?', ['Understanding → applying', 'Remembering → understanding', 'Evaluating → creating', 'None'], 0, 'Encouragement builds confidence to apply.', 'medium'],
    ['Sorting features of models into common and uncommon builds…', ['Analytical competency', 'Memory only', 'Typing skill', 'Emotional intelligence only'], 0, 'Classification is analysis.', 'easy'],
    ['Which activity builds evaluative competency?', ['Judging which vocational skill produced the most livelihood', 'Copying notes', 'Listening to music', 'Drawing a logo'], 0, 'Judging outcomes is evaluation.', 'medium'],
    ['"Reverse" applied to the primary-school learning app meant…', ['Adapting it for high-school students', 'Deleting it', 'Making it slower', 'Removing games'], 0, 'Reverse for students with greater maturity.', 'hard'],
    ['Which competency do learners build by interacting with target audiences?', ['Effective communication', 'Physical fitness', 'Accounting', 'Coding'], 0, 'Communication.', 'easy'],
    ['According to the book, experiential learning builds…', ['Cognitive and emotional competencies', 'Only memory', 'Only technical skills', 'Nothing measurable'], 0, 'Both cognitive and emotive competencies.', 'medium'],
  ]
);
