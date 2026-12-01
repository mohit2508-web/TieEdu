// Module 7 — From prototype to product (book Unit 7, pp. 43-49).
import { dtModule } from './helpers';

export const module7 = dtModule(
  7,
  'From Prototype to Product',
  'Turning a user-approved prototype into a product with frugal engineering, bricolage and lean methodology.',
  [
    {
      id: 'dt-l7-1',
      title: 'Handing over to production — and frugal engineering',
      summary: 'Keep the product true to the approved prototype, and make it simple and affordable.',
      simple:
        'Once users love the prototype, you work with the factory team so the real product stays exactly like it. Frugal engineering means making it simpler and cheaper while keeping what matters, so even people with little money can buy it.',
      minutes: 11,
      learn: [
        'Explain the Design Thinker\'s role in product development',
        'Define frugal engineering and frugal innovation',
        'List the five principles and four advantages of frugal innovation',
      ],
      body: `When usability is confirmed and users are satisfied, the prototype becomes a **product**. Design Thinkers **work with the production team** to make sure the product follows the features **users already approved**.

Three development approaches are preferred: **frugal engineering**, **bricolage** and **lean methodology**.

### Frugal engineering
Frugal engineering **reduces the complexity and cost** of a product or service — and of making it — while **focusing on its core function**.

Three definitions quoted in the book:
- **Tiwari & Herstatt (2012):** clever products and services that **use fewer physical and economic resources** across the whole value chain, lowering ownership cost while **meeting or beating quality benchmarks**.
- **Hossain (2016):** a solution that emerges **despite limits of money, people, technology and other resources**, costs less than competing options, and **serves customers who would otherwise go unserved**.
- **Oxford Review:** low-cost new products and designs created for, or coming out of, the **bottom of the pyramid** — the underprivileged end of the mass market.

### Five principles
1. **Simplicity** — in design, manufacturing and business model, which lowers cost and widens access.
2. **Affordability** — prices that people of **all income levels** can pay, opening up emerging markets.
3. **Lower production cost, higher profitability** — use resources efficiently and **minimise waste**.
4. **Resilience** — read market changes quickly and adapt the product to changing needs, which builds **competitive advantage**.
5. **Environmental sustainability** — eco-friendly products with a **smaller carbon footprint**.

### Four advantages
**Cost savings · market expansion · increased competitiveness · environmental sustainability.** Frugal innovation helps close the **poverty gap** by making good products affordable in developing economies.`,
      tryIt: {
        title: 'Make it frugal',
        prompt:
          'Take a product that is too expensive for many families (for example a water purifier). Suggest one change for each principle: simplicity, affordability, lower cost, resilience, sustainability.',
      },
      card: [
        'Design Thinkers make sure the product matches the user-approved prototype.',
        'Frugal engineering: less complexity and cost, same core function.',
        'Principles: simplicity, affordability, lower cost, resilience, sustainability.',
        'Advantages: cost savings, market expansion, competitiveness, sustainability.',
      ],
      quiz: [
        [
          'Frugal engineering focuses on…',
          ['Reducing cost and complexity while keeping the core function', 'Adding as many features as possible', 'Making luxury products', 'Removing all testing'],
          0,
          'It reduces complexity and cost with focus on core functionality.',
        ],
        [
          'According to Hossain (2016), frugal innovation serves customers who…',
          ['Would otherwise go unserved', 'Already own everything', 'Live only in cities', 'Buy only luxury goods'],
          0,
          'It meets the needs of customers who would otherwise go unserved.',
        ],
        [
          'Which is NOT a principle of frugal innovation?',
          ['Maximum complexity', 'Simplicity', 'Affordability', 'Resilience'],
          0,
          'Frugal innovation emphasises simplicity, not complexity.',
        ],
      ],
    },
    {
      id: 'dt-l7-2',
      title: 'Bricolage: building with what you have',
      summary: 'Recombining available resources, and the Lakadong turmeric story from Meghalaya.',
      simple:
        'Bricolage means using whatever you already have around you — people, materials, local knowledge — and putting them together in a new way. You try, learn and improve until it works, and because you use local things, it stays cheap.',
      minutes: 11,
      learn: [
        'Define bricolage and entrepreneurial bricolage',
        'Explain how bricolage keeps cost low',
        'Retell the Lakadong turmeric case',
      ],
      body: `The term **bricolage** comes from the French anthropologist **Claude Lévi-Strauss**. It means **identifying the resources already available and recombining them** to create something new and effective. He contrasted the **bricoleur** (who works with what is at hand) with the **engineer**.

### Entrepreneurial bricolage
In entrepreneurship, bricolage is an **iterative, experimental** way of solving problems. The entrepreneur keeps **experimenting, shaping and re-engineering** using the resources they have. Through **trial and error**, they reach the solution that meets the target audience's needs **most cost-effectively**.

Because it uses available resources, **development cost stays low** and customers can afford the product. It builds a habit of **continuous learning and problem-solving**.`,
      example: {
        title: 'Lakadong turmeric in Meghalaya',
        text: `**Background:** Trinity Saioo, a school teacher in Meghalaya, learned that **curcumin**, an antioxidant good for health, is most concentrated in a turmeric variety called **Lakadong**. But local farmers were growing **Lachein**, a low-curcumin variety, because they lacked know-how — and its low returns trapped them in poverty.

**Objectives:** improve the livelihood of farmers and local women, and improve community well-being through sustainable production of curcumin-rich Lakadong turmeric.

**Resources used (all local):** Trinity Saioo as trainer and mentor; trainers of the state agriculture/horticulture department; the Spices Board; local farmers; women's self-help groups (SHGs); Lakadong seeds; organic fertiliser from cow dung, cow urine and vermicompost.

**What was done:** farmers were motivated and trained, then certified; an organic pesticide was made from local materials; farmers and SHG women formed an alliance to dry, slice and pack the turmeric; local youth organisations sold it to other North-Eastern states.

**Outcomes:** production rose; quality improved through organic methods; sales reached beyond the local market; SHG women gained employment; livelihoods improved; an entrepreneurial culture grew among women; the local economy got a boost; and the **Indian Council of Agricultural Research** recognised the importance of Lakadong cultivation.`,
      },
      tryIt: {
        title: 'Bricolage in your area',
        prompt:
          'List five resources already available in your town (a skill, a local crop, a group, a building, a material). Combine any two or three into one idea that could help people earn or live better.',
      },
      card: [
        'Bricolage = recombining available resources (Lévi-Strauss).',
        'Entrepreneurial bricolage is iterative: experiment, learn, re-engineer.',
        'Using local resources keeps cost low and products affordable.',
        'Lakadong turmeric: local people, seeds and organic inputs transformed livelihoods.',
      ],
      quiz: [
        [
          'Who first coined the term bricolage?',
          ['Claude Lévi-Strauss', 'Tim Brown', 'Edward de Bono', 'Hossain'],
          0,
          'The French anthropologist Claude Lévi-Strauss.',
        ],
        [
          'Why were farmers in the case poor before the initiative?',
          ['They grew a low-curcumin variety with low returns', 'They had no land', 'Turmeric was banned', 'They grew only rice'],
          0,
          'They cultivated Lachein, which gave low returns.',
        ],
        [
          'What role did women\'s self-help groups play?',
          ['Drying, slicing and packing the turmeric', 'Certifying farmers', 'Inventing the seeds', 'Running the Spices Board'],
          0,
          'SHG women did the drying, slicing and packaging.',
        ],
      ],
    },
    {
      id: 'dt-l7-3',
      title: 'Lean methodology',
      summary: 'Quality function deployment, waste reduction, exploring alternatives and value stream mapping.',
      simple:
        'Lean means giving customers the most value with the least waste. Turn what customers want into clear product specs, cut wasted time and material, try several options, and map every step from order to delivery to find waste.',
      minutes: 9,
      learn: ['Explain the four lean features in the book', 'Describe a value stream map'],
      body: `Lean methodology aims to **maximise value and minimise waste** while turning a prototype into a product. The book lists four features:

| Feature | What it does |
|---|---|
| **Quality Function Deployment (QFD)** | Turns **customer needs into product specifications**, and plans how to close the gap between them, to maximise value. |
| **Waste reduction** | Cuts waste of **time, human effort, energy and materials** through continual re-engineering of the production process. |
| **Rapidly explore alternatives** | Develop several good options for product development to maximise value. |
| **Value Stream Mapping (VSM)** | A diagram of **every step in the material and information flow** from **order to delivery**, used to keep finding and removing waste. |

A **value stream** includes **all** activities needed to make a product — both those that **create value** and those that **don't** — from getting raw materials to delivering the final product to the customer.`,
      diagram: {
        title: 'A simple value stream',
        mermaid: `flowchart LR
  O[Order] --> RM[Raw material] --> M[Make] --> Q[Quality check] --> P[Pack] --> D[Deliver]
  RM -. waiting .-> W1((waste?))
  Q -. rework .-> W2((waste?))`,
      },
      tryIt: {
        title: 'Map a value stream',
        prompt:
          'Map the steps from "customer orders a tiffin" to "tiffin delivered" for a home kitchen business. Mark each step as value-creating or not. Which non-value step could you remove?',
      },
      card: [
        'Lean = maximum value, minimum waste.',
        'QFD turns customer needs into product specifications.',
        'Reduce waste of time, effort, energy and materials.',
        'VSM maps every step from order to delivery, value-creating or not.',
      ],
      quiz: [
        [
          'Which lean tool turns customer needs into product specifications?',
          ['Quality Function Deployment', 'Value Stream Mapping', 'Bricolage', 'SCAMPER'],
          0,
          'QFD transforms customer needs into product specifications.',
        ],
        [
          'A value stream map shows…',
          ['Every step in the material and information flow from order to delivery', 'Only the advertising plan', 'Only the final product', 'The stakeholders\' opinions'],
          0,
          'VSM represents every step from order to delivery.',
        ],
      ],
    },
  ],
  [
    ['After users approve a prototype, Design Thinkers work with…', ['The production team', 'Competitors', 'Only the finance team', 'Nobody'], 0, 'They collaborate with the production team.', 'easy'],
    ['Which three development approaches does the book name?', ['Frugal engineering, bricolage, lean methodology', 'SCAMPER, Six Hats, brainstorming', 'Scrum, Kanban, Waterfall', 'Persona, empathy map, POV'], 0, 'Those are the three preferred approaches.', 'easy'],
    ['"Bottom of the pyramid" refers to…', ['The underprivileged lower end of the mass market', 'The top management', 'Luxury customers', 'A type of prototype'], 0, 'Oxford Review\'s definition of frugal innovation.', 'medium'],
    ['The resilience principle helps companies…', ['Adapt quickly to changing market needs', 'Ignore customer feedback', 'Raise prices', 'Avoid testing'], 0, 'Resilience means accommodating market volatility.', 'medium'],
    ['Entrepreneurial bricolage relies on…', ['Trial and error with available resources', 'Large external funding', 'Imported machines only', 'Avoiding experiments'], 0, 'It is iterative and uses available resources.', 'medium'],
    ['In the Lakadong case, organic pesticide was made from…', ['Cow dung, cow urine and vermicompost', 'Imported chemicals', 'Plastic waste', 'Petrol'], 0, 'Local organic materials were used.', 'easy'],
    ['Which body recognised the Lakadong initiative?', ['Indian Council of Agricultural Research', 'World Bank', 'NASA', 'Reserve Bank of India'], 0, 'ICAR recognised it.', 'hard'],
    ['Which is a lean feature that reduces wasted time, effort, energy and materials?', ['Waste reduction', 'Brand repositioning', 'Persona creation', 'Six Thinking Hats'], 0, 'Waste reduction through continual re-engineering.', 'easy'],
    ['A value stream includes…', ['Both value-creating and non-value-creating activities', 'Only profitable activities', 'Only marketing', 'Only the final sale'], 0, 'All requisite activities, value-creating or not.', 'hard'],
    ['Frugal innovation helps close which gap in developing economies?', ['The poverty gap', 'The generation gap', 'The design gap', 'The trade gap'], 0, 'It provides affordable products to overcome the poverty gap.', 'medium'],
  ]
);
