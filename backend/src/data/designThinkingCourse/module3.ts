// Module 3 — The Design Thinker's toolkit (book Unit 3, pp. 12-20).
import { dtModule } from './helpers';

export const module3 = dtModule(
  3,
  'The Design Thinker\'s Toolkit',
  'Ten practical tools — from visualisation and journey maps to affinity diagrams, storyboards and stakeholder maps.',
  [
    {
      id: 'dt-l3-1',
      title: 'Visualisation and experience mapping',
      summary: 'Think in pictures, and map a customer\'s journey from awareness to loyalty.',
      simple:
        'Picture the problem and the better future in your mind, without words. Then follow your customer step by step — from first noticing a problem to loving a brand — and note what they feel at each step.',
      minutes: 9,
      learn: [
        'Explain visualisation and three ways Design Thinkers use it',
        'Describe what an experience map captures',
        'Name the five stages of a customer journey',
      ],
      body: `### Tool 1: Visualisation
Visualisation is the ability to **form pictures in your mind**. It helps you create ideas, understand facts and redesign a system **through images instead of words and numbers**.

Design Thinkers use it not only to draw prototypes, but also to:
- see the **impact of a problem** on people's lives,
- generate **visually striking ideas** for solving it, and
- **imagine the future** — how users will live once they are free of the problem.

### Tool 2: Experience mapping
An experience map captures the **experiences, feelings and activities** of customers while they interact with a product or service. Customers move through five stages:

| Stage | What happens |
|---|---|
| **Awareness** | They realise they have a problem. |
| **Consideration** | They decide they need some product or service to solve it. |
| **Decision** | They choose a specific product or service to buy. |
| **Retention** | They buy it and tend to stay with that brand. |
| **Loyalty** | They become loyal and recommend the brand to others. |

At each stage, the team asks: *What is the customer doing? Thinking? Feeling? Where are they frustrated?* Those pain points become opportunities.`,
      diagram: {
        title: 'Customer journey stages',
        mermaid: `flowchart LR
  A[Awareness] --> C[Consideration] --> D[Decision] --> R[Retention] --> L[Loyalty]`,
      },
      tryIt: {
        title: 'Map your own journey',
        prompt:
          'Think of the last phone or appliance you bought. For each of the five stages, write one line on what you did and one word for how you felt. Where was the worst moment? That is where a Design Thinker would start.',
      },
      card: [
        'Visualisation = thinking in pictures to see problems, ideas and a better future.',
        'Experience map = experiences, feelings and actions of customers with a product.',
        'Journey: awareness → consideration → decision → retention → loyalty.',
        'Pain points along the journey are opportunities for design.',
      ],
      quiz: [
        [
          'In which journey stage does a customer first realise they have a problem?',
          ['Awareness', 'Decision', 'Retention', 'Loyalty'],
          0,
          'Awareness is when customers become aware they are facing a problem.',
        ],
        [
          'A customer who recommends a brand to friends is in the…',
          ['Loyalty stage', 'Consideration stage', 'Awareness stage', 'Decision stage'],
          0,
          'Loyal customers advocate the brand to potential customers.',
        ],
        [
          'Which is NOT a use of visualisation named in the book?',
          ['Calculating the product\'s tax', 'Seeing the impact of a problem', 'Generating visual ideas', 'Imagining users\' future life'],
          0,
          'Visualisation works through images, not calculations.',
        ],
      ],
    },
    {
      id: 'dt-l3-2',
      title: 'Mind maps, brainstorming and scenario maps',
      summary: 'Branch ideas from a centre, generate ideas freely as a team, and map what users actually do.',
      simple:
        'A mind map grows ideas like branches from one main idea. Brainstorming lets everyone in the team share ideas freely. A scenario map follows a user step by step while they use a product, so you can spot what to improve.',
      minutes: 10,
      learn: [
        'Build a mind map and explain what it shows',
        'Explain how brainstorming should be run',
        'List the five parts of a scenario map',
      ],
      body: `### Tool 3: Mind mapping
Start with a **central idea** (or the problem statement). Draw new ideas linked to it, then further ideas branching from those.

A mind map shows:
- how new ideas stay **relevant** to the central problem,
- how one idea can lead to **several different outcomes**, each useful in its own way,
- the **bottlenecks** (obstacles) to implementing an idea, and
- logical **solutions** to get past those bottlenecks.

It is both a **creative** and an **analytical** tool, and it encourages **divergent thinking**.

### Tool 4: Brainstorming
Brainstorming helps the team produce **many different ideas**. It is **democratic** — every member is encouraged to contribute. The team leader creates an **open, unrestrictive atmosphere** and invites everyone to think about the problem statement and suggest ways to solve it.

### Tool 5: Scenario map
A *scenario* is a series of actions or events. A scenario map **captures and records what users do** while using a product or service to complete a task. It reveals their whole experience, so the team can redesign the product to make it **more comfortable and pleasant**.

Five parts of a scenario map:
1. **Actor** — the end user
2. **Motivation** — why they want to do the task
3. **Intention** — what they plan to do
4. **Action** — what they actually do
5. **Resolution** — how it ends (well or badly)`,
      example: {
        title: 'Scenario mapping a health supplement',
        text: 'A designer works for a company selling a fibre-based natural laxative. The goal is to capture how **senior citizens** and **busy middle-aged professionals with irregular eating habits** actually use the supplement day to day — and then improve the product and its packaging around what they do.',
      },
      diagram: {
        title: 'Parts of a scenario map',
        mermaid: `flowchart LR
  A[Actor] --> M[Motivation] --> I[Intention] --> Ac[Action] --> R[Resolution]`,
      },
      tryIt: {
        title: 'Two-minute mind map',
        prompt:
          'Write "Reduce plastic waste at home" in the centre of a page. Add four branches of ideas, then two smaller branches on each. Circle one bottleneck and write one way past it.',
      },
      card: [
        'Mind map: ideas branching from a centre; shows outcomes, bottlenecks and fixes.',
        'Brainstorming: democratic, open, every member contributes ideas.',
        'Scenario map: actor, motivation, intention, action, resolution.',
        'Mind maps and brainstorming both support divergent thinking.',
      ],
      quiz: [
        [
          'Which tool records what users actually do while completing a task with a product?',
          ['Scenario map', 'Venn diagram', 'Stakeholder map', 'Affinity diagram'],
          0,
          'A scenario map documents the user\'s activities while using a product.',
        ],
        [
          'What kind of atmosphere should a brainstorming session have?',
          ['Open and unrestrictive, where everyone contributes', 'Strict, with only the leader speaking', 'Silent, with written tests', 'Competitive, with prizes for rejecting ideas'],
          0,
          'Brainstorming is democratic and unrestrictive.',
        ],
        [
          'Besides ideas, what else can a mind map show?',
          ['Bottlenecks to an idea and ways past them', 'The company\'s balance sheet', 'Customer phone numbers', 'Only the final product'],
          0,
          'Mind maps also show obstacles and strategic solutions.',
        ],
      ],
    },
    {
      id: 'dt-l3-3',
      title: 'Affinity diagrams, Venn diagrams and storyboards',
      summary: 'Group similar ideas, find the common core, and tell the user\'s story in pictures.',
      simple:
        'Put similar ideas in the same group. Find what all the ideas share — that is your core — and keep what makes each one special. Then tell the user\'s day as a picture story so everyone understands them.',
      minutes: 10,
      learn: [
        'Use an affinity diagram to group ideas',
        'Use a Venn diagram to find the common core and the unique parts of ideas',
        'Explain how a storyboard is built from research',
      ],
      body: `### Tool 6: Affinity diagram
Gather all the ideas and **place similar ideas together** in categories. Each category holds ideas that have a **close affinity** (similarity) to each other. This makes a large pile of ideas easy to understand.

### Tool 7: Venn diagram — convergence and divergence
A Venn diagram helps **merge ideas that overlap**:
- the **shared part** of the ideas becomes the common core (convergence), and
- the **unique part** of each idea is kept, which can lead to **several different products** (divergence).

### Tool 8: Storyboard
A storyboard is a **series of pictures arranged in order**, like a comic strip.

Design Thinkers first do **ethnographic research** — empathy-driven study of people's needs, problems, thoughts, emotions, behaviour and culture. The findings are written as a **story of the user's daily life**, showing their hopes, feelings, needs and problems. Each part of the story is drawn, and the drawings are arranged in sequence to form the storyboard.`,
      example: {
        title: 'Seven ideas to improve apple juice',
        text: `A team of seven each suggested an improvement:
1. Cinnamon + lime concentrate (more vitamin C)
2. Cinnamon + vinegar (better taste)
3. Cinnamon + carrot and beetroot juice (more flavonoids)
4. Cinnamon + orange rind extract (antioxidants, heart health)
5. Cinnamon + clove (digestive and oral health)
6. Cinnamon + honey (immunity)
7. Cinnamon + soda (zest and fizz)

**Common factor:** all seven agreed apple juice + cinnamon is good for both health and taste — that is the **convergence**.
**Unique factors:** each idea's extra ingredient was kept — the **divergence**. The result was **seven new extensions of the apple juice brand**.`,
      },
      tryIt: {
        title: 'Sort and merge',
        prompt:
          'Write 8 ideas for making a school canteen healthier on sticky notes or paper slips. Group them into 3 affinity categories. Then for one category, write the common core all its ideas share and one unique part you would keep.',
      },
      card: [
        'Affinity diagram: group similar ideas into categories.',
        'Venn diagram: the shared part converges; unique parts can diverge into different products.',
        'Storyboard: a picture story of the user\'s life, built from ethnographic research.',
        'Apple juice example: one common core, seven brand extensions.',
      ],
      quiz: [
        [
          'In the apple juice example, what was the common factor all seven ideas shared?',
          ['Apple juice with cinnamon', 'Apple juice with soda', 'Apple juice with honey', 'Apple juice with vinegar'],
          0,
          'All seven members agreed on the apple juice and cinnamon combination.',
        ],
        [
          'Placing similar ideas in the same category is done with…',
          ['An affinity diagram', 'A storyboard', 'A stakeholder map', 'A scenario map'],
          0,
          'Affinity diagrams group ideas with close similarity.',
        ],
        [
          'A storyboard is built from findings of…',
          ['Ethnographic research', 'Sales targets', 'Factory audits', 'Tax returns'],
          0,
          'Empathy-driven ethnographic research is turned into a picture story.',
        ],
      ],
    },
    {
      id: 'dt-l3-4',
      title: 'Feedback framework and stakeholder maps',
      summary: 'Act on feedback in four situations, and manage everyone who can help or hurt the project.',
      simple:
        'When users give feedback, decide whether the prototype is fine, needs fixing, or whether the idea itself is wrong. And list every person or group around the project — some help, some oppose — so you know how to work with each.',
      minutes: 11,
      learn: [
        'Use the feedback framework to choose the right action',
        'Explain why stakeholders matter in a design project',
        'Use the two stakeholder maps: knowledge-based and power–interest',
      ],
      body: `### Tool 9: Feedback framework and action plan
Collect and organise feedback from **users, stakeholders and the team**, then act according to what it says:

| Feedback says… | What the team does |
|---|---|
| **The prototype works and solves the problem** | Work with the product development team to turn the user-endorsed prototype into a commercial product. |
| **Users are confused about how it works** | Re-engineer the prototype to make it more user-friendly. |
| **The idea is fine, but the prototype must change** | Find the **adverse factor** making users reject it, remove it, and make the prototype suit users. |
| **The idea itself must change** | Check the gap between the idea and the problem statement, then modify the idea so it truly solves the users' problems. |

### Tool 10: Stakeholder map
Stakeholders are the people and groups connected to a project. Active stakeholders can **shape opinion** and influence users — they can **speed up or slow down** the whole project. A stakeholder map records:
- who they are and how they relate to the project,
- what they want from it, and whether they genuinely care for the users,
- how they can encourage users to take part,
- whether they have **vested interests**, how to satisfy them, and what happens if those interests are ignored or met,
- how the stakeholders relate to each other.

**Map A — by knowledge and attitude**

| | Supportive | Opposing |
|---|---|---|
| **Aware** of the project | Keep them **informed** of progress and problems so they can help. | A **risk** — **negotiate** with them. |
| **Unaware** of the project | Make them aware so their support grows. | Explain the project's benefits to **change their attitude** and win them over. |

**Map B — by power and interest**

| | Low interest | High interest |
|---|---|---|
| **High power** | **Satisfy** their needs and use their advice. | **Manage closely** and keep them engaged. |
| **Low power** | **Maintain** a working relationship. | Build a **good relationship** so they stay supportive as they gain power. |`,
      tryIt: {
        title: 'Map the stakeholders of a village water project',
        prompt:
          'A team designs a new water-storage system for a village. List six stakeholders (for example: sarpanch, women who fetch water, a local plumber, a tanker owner…). Place each in the power–interest grid and write one action for each.',
        hint: 'Who might lose income if the project succeeds? That person may be "aware and opposing".',
      },
      mistakes: [
        { mistake: 'Ignoring stakeholders who are not users.', fix: 'Active stakeholders influence users and can speed up or block the project — map them early.' },
        { mistake: 'Changing the whole idea when only the prototype is the problem.', fix: 'Use the feedback framework to see whether the prototype or the idea needs changing.' },
      ],
      card: [
        'Feedback framework: works → commercialise; confusing → simplify; prototype wrong → remove the adverse factor; idea wrong → revisit against the problem statement.',
        'Stakeholders can accelerate or slow down a project.',
        'Knowledge map: aware/unaware × supportive/opposing.',
        'Power–interest map: satisfy, manage closely, maintain, build relationship.',
      ],
      quiz: [
        [
          'A stakeholder who is aware of the project and opposes it should be…',
          ['Negotiated with, as a risk', 'Ignored completely', 'Made the project leader', 'Kept unaware'],
          0,
          'Aware and opposing stakeholders are a risk and require negotiation.',
        ],
        [
          'High power, high interest stakeholders should be…',
          ['Managed closely and kept engaged', 'Only informed once a year', 'Ignored', 'Given a working relationship only'],
          0,
          'They need close management and strategic engagement.',
        ],
        [
          'Users find a prototype confusing to use, but like the idea. What should the team do?',
          ['Re-engineer the prototype to make it more user-friendly', 'Drop the whole idea', 'Launch it as it is', 'Change the problem statement'],
          0,
          'Conceptual ambiguity about functionality is fixed by making the prototype more user-friendly.',
        ],
        [
          'Unaware stakeholders who oppose the project can be won over by…',
          ['Explaining the project\'s benefits to them', 'Excluding them from meetings', 'Paying them to stay quiet', 'Ignoring their questions'],
          0,
          'The book suggests changing their attitude by making them aware of the benefits.',
        ],
      ],
    },
  ],
  [
    ['Which tool captures customers\' experiences and feelings across their journey?', ['Experience mapping', 'Venn diagram', 'Brainstorming', 'Affinity diagram'], 0, 'Experience maps follow the customer journey.', 'easy'],
    ['The customer journey stage where customers choose a specific product is…', ['Decision', 'Awareness', 'Loyalty', 'Consideration'], 0, 'Decision is when they choose what to buy.', 'easy'],
    ['Which tool grows new ideas linked to a central idea?', ['Mind mapping', 'Stakeholder map', 'Feedback framework', 'Storyboard'], 0, 'Mind maps branch out from a centre.', 'easy'],
    ['The five parts of a scenario map are actor, motivation, intention, action and…', ['Resolution', 'Revenue', 'Rejection', 'Repositioning'], 0, 'The last component is resolution.', 'medium'],
    ['In a Venn diagram of ideas, the overlapping part represents…', ['The common core where ideas converge', 'The ideas to discard', 'The stakeholders', 'The prototype cost'], 0, 'Shared parts converge into a common core.', 'medium'],
    ['Low power, high interest stakeholders should be…', ['Kept in a good relationship so they stay supportive as they gain power', 'Ignored', 'Negotiated with as a risk', 'Removed from the project'], 0, 'Build a conducive relationship with them.', 'medium'],
    ['A storyboard is…', ['A sequence of pictures telling the user\'s story', 'A list of product prices', 'A stakeholder grid', 'A test score sheet'], 0, 'It arranges illustrations in sequence.', 'easy'],
    ['Users reject a prototype even though they liked the idea. According to the feedback framework, the team should…', ['Find and remove the adverse factor in the prototype', 'Change the problem statement', 'Stop the project', 'Launch anyway'], 0, 'The adverse factor creates the gap between idea and prototype.', 'hard'],
    ['How many brand extensions came from the apple juice example?', ['Seven', 'One', 'Three', 'Ten'], 0, 'Seven uncommon factors led to seven extensions.', 'medium'],
    ['Why do stakeholders with vested interests need attention?', ['Ignoring them can create negative consequences for the project', 'They always become users', 'They decide the product colour', 'They fund every project'], 0, 'The book asks what negative consequences arise if vested interests are ignored.', 'hard'],
  ]
);
