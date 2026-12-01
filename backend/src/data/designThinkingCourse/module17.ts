// Module 17 — Design Thinking in the strategic functions of an enterprise (book Unit 17, pp. 150-154).
import { dtModule } from './helpers';

export const module17 = dtModule(
  17,
  'Design Thinking and Business Strategy',
  'How Design Thinking strengthens SWOT, the Business Model Canvas, competitive advantage, goal planning and PESTLE analysis.',
  [
    {
      id: 'dt-l17-1',
      title: 'SWOT with a Design Thinking lens',
      summary: 'Build strengths, fill gaps, use opportunities and reduce threats — with people at the centre.',
      simple:
        'SWOT lists a company\'s strengths, weaknesses, opportunities and threats. Design Thinkers help at each one: build the right resources, find why gaps exist and train people, prepare teams to grab chances, and plan against dangers.',
      minutes: 9,
      learn: ['Define each part of SWOT as the book does', 'Explain the Design Thinker\'s contribution to each part'],
      body: `| Part | Meaning (from the book) | How Design Thinking helps |
|---|---|---|
| **Strengths** | The human, material, financial and intellectual resources that help the enterprise reach goals and solve problems. | Analyse goals and problems, then design a **customised resource pool**. |
| **Weaknesses** | **Resource gaps** that make goals and problem-solving hard. | Find the **root cause** of each gap and design interventions such as **training and coaching**. |
| **Opportunities** | **External** prospects that help if used wisely. | Identify the right ones and **build staff competencies** to use them well. |
| **Threats** | **External** factors that block growth and goals. | Identify present and future threats and design **interventions to reduce** them. |`,
      tryIt: {
        title: 'SWOT a small business',
        prompt: 'Do a quick SWOT for a local tea stall or tuition centre. For the biggest weakness, write its likely root cause and one Design Thinking intervention.',
      },
      card: [
        'Strengths and weaknesses are internal; opportunities and threats are external.',
        'Weakness = a resource gap; find its root cause first.',
        'Design Thinking builds competencies to use opportunities and counter threats.',
      ],
      quiz: [
        [
          'In SWOT, opportunities and threats are…',
          ['External factors', 'Internal resources', 'Employee feelings', 'Product features'],
          0,
          'Both are externally emerged factors.',
        ],
        [
          'How does Design Thinking address a resource gap?',
          ['Find its root cause and design interventions like training', 'Ignore it', 'Hire a competitor', 'Raise prices'],
          0,
          'Root-cause analysis then training and coaching.',
        ],
      ],
    },
    {
      id: 'dt-l17-2',
      title: 'The Business Model Canvas and hard-to-copy advantage',
      summary: 'Design Thinking\'s role in value proposition, customer relations, channels and resources — and in rarity and imitability.',
      simple:
        'A business model canvas is one page showing how a business creates and delivers value. Design Thinkers improve the parts customers feel most. And products that are rare and hard to copy keep customers coming back.',
      minutes: 10,
      learn: ['List the nine blocks of the Business Model Canvas', 'Explain Design Thinking\'s role in four blocks', 'Explain rarity and imitability'],
      body: `### The Business Model Canvas
Nine blocks: **customer segments, value proposition, channels (distribution), customer relationships, revenue streams, key resources, key activities, key partners, cost structure.**

Design Thinking strengthens:
- **Value proposition:** find users' needs and problems → user-validated prototypes → products rich in **customer-preferred value**.
- **Customer relationships:** understand customers' **psychological needs** and help marketing and PR design relationship strategies that meet them.
- **Channels of distribution:** design supply chains for **fast, seamless delivery**.
- **Key resources and activities:** help the product team choose **high-quality raw materials** and use people efficiently, building finished products precisely with **agile and lean** methods — collaboration, co-creation and less waste.

### Rarity and imitability — an "unfair advantage"
- A product's value and demand rise as its **rarity** increases.
- They also rise when it is **hard to imitate**.

Design Thinkers create innovations that are **rare in the market** and **hard for competitors to copy or counterfeit**. That exclusivity reduces competition and raises demand.`,
      tryIt: {
        title: 'Canvas in ten minutes',
        prompt: 'Fill a nine-block canvas for one product from this course (e.g. Chotukool or the clay fridge). Then name one feature that makes it hard to copy.',
      },
      card: [
        'Nine blocks: segments, value proposition, channels, relationships, revenue, resources, activities, partners, costs.',
        'Design Thinking enriches value proposition, relationships, channels and resources.',
        'Rare + hard to imitate = higher value and demand.',
      ],
      quiz: [
        [
          'Which canvas block does Design Thinking enrich by turning user-validated prototypes into products?',
          ['Value proposition', 'Cost structure', 'Key partners', 'Revenue streams'],
          0,
          'Customer-preferred value propositions.',
        ],
        [
          'Value and demand rise when a product is rare and…',
          ['Hard to imitate', 'Easy to copy', 'Very common', 'Unbranded'],
          0,
          'Low imitability protects exclusivity.',
        ],
      ],
    },
    {
      id: 'dt-l17-3',
      title: 'Closing the gap between goal and result — and PESTLE',
      summary: 'Backward integration in four steps, and scanning the six external forces.',
      simple:
        'Start from the goal and work backwards: what do we need, what must we do, and what could stop us? Then scan the outside world — politics, economy, society, technology, law and environment — for chances and dangers.',
      minutes: 9,
      learn: ['Use the four-step backward integration method', 'Name the six PESTLE areas and how Design Thinking uses them'],
      body: `### Reducing the gap between objective and outcome — backward integration
1. **Analyse the goals** of the enterprise.
2. **Determine the resources** needed to reach them.
3. **Chart the activities** that must be done.
4. **Design strategies** to remove problems and obstacles on the way.

Working backwards from the goal keeps every activity tied to it, **shrinking the gap** between what was planned and what is achieved.

### PESTLE analysis
Six external areas: **Political, Economic, Social, Technological, Legal, Environmental.**

Design Thinkers run a PESTLE analysis to find **opportunities and threats** in each area, then design interventions so the enterprise can **seize the opportunities** and **reduce the threats**.`,
      diagram: {
        title: 'Backward integration',
        mermaid: `flowchart RL
  G[Goal] --> R[Resources needed] --> A[Activities] --> S[Strategies against obstacles]`,
      },
      tryIt: {
        title: 'PESTLE for a new idea',
        prompt: 'For an app that books home visits by nurses for elderly people, write one opportunity or threat under each PESTLE letter.',
      },
      card: [
        'Backward integration: goal → resources → activities → strategies against obstacles.',
        'PESTLE: political, economic, social, technological, legal, environmental.',
        'Use PESTLE to find external opportunities and threats, then design responses.',
      ],
      quiz: [
        [
          'What is the first step of backward integration?',
          ['Analyse the goals of the enterprise', 'Hire more staff', 'Launch the product', 'Cut costs'],
          0,
          'Start from the goals.',
        ],
        [
          'In PESTLE, the "L" stands for…',
          ['Legal', 'Local', 'Logistics', 'Labour'],
          0,
          'Political, Economic, Social, Technological, Legal, Environmental.',
        ],
      ],
    },
  ],
  [
    ['In SWOT, a "weakness" is described in the book as…', ['A resource gap', 'An external threat', 'A competitor\'s strength', 'A market opportunity'], 0, 'Weakness = resource gap.', 'easy'],
    ['Design Thinking helps use opportunities by…', ['Building staff competencies to use them wisely', 'Waiting for them to pass', 'Avoiding risk entirely', 'Copying competitors'], 0, 'Crystallising competencies.', 'medium'],
    ['How many blocks does the Business Model Canvas have?', ['Nine', 'Four', 'Six', 'Twelve'], 0, 'Nine components.', 'easy'],
    ['Design Thinking helps distribution channels by…', ['Designing supply chains for fast, seamless delivery', 'Raising prices', 'Cutting staff', 'Removing products'], 0, 'Effective supply chains.', 'medium'],
    ['A product that is hard to imitate…', ['Faces less competition and keeps demand high', 'Always fails', 'Is always expensive', 'Needs no customers'], 0, 'Low imitability protects demand.', 'medium'],
    ['Backward integration starts from…', ['The goal', 'The budget', 'The competitor', 'The logo'], 0, 'It works backwards from goals.', 'easy'],
    ['PESTLE looks at…', ['External forces', 'Employee feelings', 'Product colours', 'Office layout'], 0, 'Six external areas.', 'easy'],
    ['Which PESTLE area covers new technology trends?', ['Technological', 'Legal', 'Political', 'Social'], 0, 'T = technological.', 'easy'],
    ['Product teams guided by Design Thinkers build finished products using…', ['Agile and lean methods', 'Only manual labour', 'No testing', 'Random processes'], 0, 'Agile and lean for precision and less waste.', 'hard'],
    ['What is the purpose of reducing the gap between objective and outcome?', ['Making sure results match what was planned', 'Increasing paperwork', 'Avoiding goals', 'Hiring consultants'], 0, 'Aligning outcome with objective.', 'medium'],
  ]
);
