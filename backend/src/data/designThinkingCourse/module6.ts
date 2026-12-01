// Module 6 — Testing prototypes (book Unit 6, pp. 35-42).
import { dtModule } from './helpers';

export const module6 = dtModule(
  6,
  'Testing Prototypes',
  'Six criteria for testing, why testing saves money, user vs usability testing, and how to run a test — with real field examples.',
  [
    {
      id: 'dt-l6-1',
      title: 'The six things you test',
      summary: 'Physical features, functionality, cultural fit, ease, need satisfaction and affordability.',
      simple:
        'When people try your prototype, check six things: do they like how it looks, does it work, does it suit their feelings and culture, is it easy, does it solve their problem, and can they afford it?',
      minutes: 10,
      learn: ['List and explain the six testing criteria', 'Match each criterion with a field example'],
      body: `In testing, practitioners **critically judge how effective a prototype is** by giving it to end users. They check six criteria:

| Criterion | The practitioner checks… |
|---|---|
| 1. **Response to physical features** | Do users like how it looks and is built? |
| 2. **Functionality** | Does the prototype work properly? |
| 3. **Emotional, behavioural and cultural fit** | Does it match users' feelings, habits and culture? |
| 4. **Ease and comfort** | Can users operate it easily and comfortably? |
| 5. **Meeting the need** | Does it satisfy the need and remove the problem? |
| 6. **Affordability** | After calculating the per-unit cost of the final product, can users afford to buy it? |`,
      example: {
        title: 'Six criteria, six real projects',
        text: `1. **Physical features:** Rural families living in fragile cottages were shown colourful **3-D digital models of planned low-cost houses** — shape, size, colours, cross-ventilation, sanitation. They were very impressed.
2. **Ease and comfort:** Flower farmers got a **marketing app** to sell directly to city buyers and escape exploitative middlemen. Testing checked whether farmers could actually use it to find buyers and take orders.
3. **Cultural fit:** Local custom is to keep the picture or clay idol of God facing **south**. Designers added a **small south-facing prayer room** in each house. Villagers were delighted their customs had been respected.
4. **Functionality:** A **low-cost rice-husking machine** let small farmers de-husk paddy at home instead of going to a mill. Testing checked whether it removed the husk precisely.
5. **Meeting the need:** Very poor rural women had **low haemoglobin**. An indigenous nutritional supplement was given daily to one group (experimental) and not to another (control). After **six months**, the experimental group had higher haemoglobin — the supplement worked.
6. **Affordability:** Farmers loved a **fertiliser/pesticide sprayer** prototype, but the projected price was too high. Using **frugal engineering**, a cheaper sprayer with equal effectiveness was designed, affordable when made at scale.`,
      },
      tryIt: {
        title: 'Test a familiar product',
        prompt: 'Pick one product at home. Score it 1–5 on each of the six criteria from the point of view of your oldest family member. Which criterion fails first?',
      },
      card: [
        'Test: physical features, functionality, cultural fit, ease, need satisfaction, affordability.',
        'Affordability is checked by calculating the per-unit cost of the final product.',
        'Cultural fit can decide acceptance — the south-facing prayer room example.',
        'An experimental vs control group shows whether a solution truly works.',
      ],
      quiz: [
        [
          'The south-facing prayer room in the low-cost house tested which criterion?',
          ['Emotional, behavioural and cultural fit', 'Affordability', 'Functionality', 'Ease and comfort'],
          0,
          'It respected the villagers\' religious custom — cultural congruence.',
        ],
        [
          'The sprayer was redesigned through frugal engineering because of…',
          ['Affordability', 'Physical features', 'Cultural fit', 'Ease of use'],
          0,
          'The first sprayer was too expensive for marginal farmers.',
        ],
        [
          'How was the nutritional supplement shown to meet the need?',
          ['Haemoglobin rose in the experimental group compared with the control group', 'Women said they liked its taste', 'It was cheaper than medicine', 'It looked attractive'],
          0,
          'After six months the experimental group had higher haemoglobin.',
        ],
      ],
    },
    {
      id: 'dt-l6-2',
      title: 'Why testing with users is worth it',
      summary: 'It cuts costs, deepens insight and raises user satisfaction.',
      simple:
        'Fixing a product after it is sold is very expensive. Testing early saves money, users give you clever suggestions, and you keep improving until they are happy.',
      minutes: 8,
      learn: ['Give three reasons to test before launch', 'Explain how testing and re-engineering work together'],
      body: `### 1. Testing cuts expenses
If a prototype becomes a product **without user testing**, trouble often comes after launch:
- **Functional problems** may force an expensive **overhaul** of products already sold.
- If the product **clashes with users' culture or feelings**, they may simply **not buy it** — a losing proposition.
- If it is **too complex** to use, revamping everything already in the market costs a lot of time and money.

So it is always wise to test with a **reliable sample of end users** first.

### 2. Testing gives deeper insight
While testing, users often give **valuable suggestions**. These sharpen the team's understanding, and the team then **works with users** to re-engineer the prototype and raise its value.

### 3. Testing raises user satisfaction
Testing runs **side by side with re-engineering**. The team keeps improving until users are **completely satisfied** with both the physical features and the core function. That satisfaction gives the team confidence to work with the **product development team** to turn the user-endorsed prototype into a product.

> Design Thinking gives the **greatest weight to users' likings and preferences** during testing.`,
      card: [
        'Untested products risk costly overhauls, rejection and expensive revamps.',
        'Users\' suggestions during testing deepen insight.',
        'Testing and re-engineering continue until users are fully satisfied.',
        'A user-endorsed prototype then goes to the product development team.',
      ],
      quiz: [
        [
          'What can happen if a product that clashes with users\' culture is launched untested?',
          ['Users may refuse to buy it', 'It will sell more', 'It will become cheaper', 'Nothing changes'],
          0,
          'Cultural contradiction can make users abstain from buying.',
        ],
        [
          'Testing and re-engineering happen…',
          ['Together, until users are fully satisfied', 'Only once, at the end', 'Never in the same project', 'Only after launch'],
          0,
          'Testing is synchronised with re-engineering.',
        ],
      ],
    },
    {
      id: 'dt-l6-3',
      title: 'User testing vs usability testing — and how to run them',
      summary: 'Qualitative or quantitative, moderated or unmoderated, remote or in person.',
      simple:
        'User testing asks "do they like it and does it fit them?". Usability testing asks "does it work and is it easy?". You can measure with stories or numbers, with or without a guide, online or face to face.',
      minutes: 11,
      learn: [
        'Distinguish user testing from usability testing',
        'Choose between qualitative and quantitative methods',
        'Choose moderated or unmoderated, remote or in-person testing',
      ],
      body: `| User testing | Usability testing |
|---|---|
| Users' **liking, preferences** and **cultural fit** with the prototype. | **Core functionality, user-friendliness** and **effectiveness** in solving the problem. |

### Three choices when running usability tests

**1. Qualitative or quantitative**
- **Qualitative:** users' **experiences, thoughts and feelings** about how the prototype works — gathered by **observation and open-ended interviews**. Used to make it more functional and friendly.
- **Quantitative:** **numbers** such as **success rates, task-completion times, error rates and satisfaction ratings**.

**2. Moderated or unmoderated**
- **Moderated:** a **facilitator guides** users (in person or online), explains the test, clears confusion, records observations, and asks gentle **probing** questions so users share honest views.
- **Unmoderated:** no facilitator. Users complete a **structured testing tool** on their own, which records their actions and answers.

**3. Remote or in person**
- **Remote:** online tools let users record their activities and give feedback; can be moderated or not.
- **In person:** at a physical location — can be **costlier and slower** if the sample is large or spread out.

> When a prototype is **complex**, **in-person, moderated** testing is essential — users cannot test it well alone or from far away.`,
      diagram: {
        title: 'Choosing a usability test',
        mermaid: `flowchart TB
  Q{Is the prototype complex?}
  Q -- Yes --> IP[In-person + moderated]
  Q -- No --> R{Users spread out?}
  R -- Yes --> RM[Remote<br/>moderated or unmoderated]
  R -- No --> IP2[In-person]`,
      },
      tryIt: {
        title: 'Design a usability test',
        prompt:
          'For the flower farmers\' marketing app: write two quantitative measures you would collect and two qualitative questions you would ask. Would you test remotely or in person? Moderated or not? Why?',
      },
      card: [
        'User testing = liking and fit. Usability testing = function, ease and effectiveness.',
        'Quantitative: success rate, completion time, error rate, satisfaction rating.',
        'Moderated tests use a facilitator who probes; unmoderated tests use a structured tool.',
        'Complex prototypes need in-person, moderated testing.',
      ],
      quiz: [
        [
          'Task-completion time is an example of…',
          ['Quantitative usability data', 'Qualitative usability data', 'User testing of preferences', 'Cultural fit'],
          0,
          'Times, success rates and error rates are numerical data.',
        ],
        [
          'Which test checks users\' liking and cultural fit?',
          ['User testing', 'Usability testing', 'Stress testing', 'Unit testing'],
          0,
          'User testing focuses on likings, preferences and cultural congruence.',
        ],
        [
          'When is in-person moderated testing essential?',
          ['When the prototype has complex features', 'When the prototype is a sketch', 'When users are all online', 'Never'],
          0,
          'Complex prototypes are hard to test remotely without a facilitator.',
        ],
      ],
    },
  ],
  [
    ['Checking whether users can afford the final product requires calculating…', ['The per-unit cost of the potential product', 'The team\'s salaries', 'The advertising budget', 'The number of competitors'], 0, 'Affordability is judged from per-unit cost.', 'medium'],
    ['The flower farmers\' app was tested mainly for…', ['Ease and comfort of use', 'Cultural fit', 'Affordability', 'Physical appearance'], 0, 'Testing checked whether farmers could use the app properly.', 'medium'],
    ['3-D digital models of houses shown to villagers tested…', ['Their response to physical features', 'The rice husker\'s function', 'The sprayer price', 'Haemoglobin levels'], 0, 'Villagers reacted to shape, colour, ventilation and sanitation.', 'easy'],
    ['Usability testing focuses on…', ['Functionality, user-friendliness and effectiveness', 'Only colour and shape', 'Only price', 'Only brand name'], 0, 'That is the definition in the book.', 'easy'],
    ['In unmoderated testing…', ['Users complete a structured tool without a facilitator', 'A facilitator asks probing questions', 'Only experts take part', 'No data is recorded'], 0, 'Unmoderated tests have no moderator.', 'medium'],
    ['Error rate is collected in…', ['Quantitative usability testing', 'Qualitative interviews only', 'Brand testing', 'Stakeholder mapping'], 0, 'It is numerical data.', 'easy'],
    ['Why can in-person testing be expensive?', ['A large or scattered sample is costly to reach', 'It needs no facilitator', 'It is always online', 'It uses no users'], 0, 'Physical testing of a spread-out sample takes time and money.', 'medium'],
    ['The rice-husking machine was tested for…', ['Functionality — removing husk precisely', 'Cultural fit', 'Colour', 'App usability'], 0, 'It checked whether it de-husked paddy with precision.', 'easy'],
    ['In the nutrition study, the group that did NOT get the supplement is the…', ['Control group', 'Experimental group', 'Focus group', 'Stakeholder group'], 0, 'The control group gets no intervention.', 'medium'],
    ['A moderator uses gentle follow-up questions to draw out honest views. This is called…', ['Probing', 'Branding', 'Sprinting', 'Mapping'], 0, 'The book calls it the art of probing.', 'hard'],
  ]
);
