// Module 5 — Ideation and prototype development (book Unit 5, pp. 26-34).
import { dtModule } from './helpers';

export const module5 = dtModule(
  5,
  'Ideation and Prototyping',
  'Turning a Point of View into many ideas with SCAMPER, mind maps, quality circles and Six Thinking Hats — then into prototypes.',
  [
    {
      id: 'dt-l5-1',
      title: 'From Point of View to ideas',
      summary: 'Prototype vs MVP, and the four paths ideas take.',
      simple:
        'Once you know the user\'s problem, you think of lots of ideas. Some ideas solve the problem directly, some are completely new, some improve an old solution, and some are happy accidents.',
      minutes: 8,
      learn: [
        'Explain when ideation starts and what it aims for',
        'Tell a prototype from a Minimum Viable Product (MVP)',
        'Name the four ideation paths',
      ],
      body: `Ideation starts **after the Point of View statement** is written. The team now generates a **flood of ideas** for solving the users' problems, aiming to build either a **prototype** or a **Minimum Viable Product (MVP)**.

| Prototype | Minimum Viable Product (MVP) |
|---|---|
| Built to **test** technical feasibility, functional effectiveness and what users like. | The **minimum** set of features a product needs to be **released in the market**. |

### Four ways ideas come about

1. **Problem to solution** — the straight path: create a customised solution for the problem in the problem statement.
2. **Revolutionary ideation** — through extensive experimental research, create a **completely new concept** never seen before.
3. **Derivation** — take an **existing solution** and change it in various ways to create prototypes with **greater value**. (SCAMPER, next lesson, is the main tool for this.)
4. **Serendipitous discovery** — while looking for a solution to one problem, the team **accidentally finds** a great solution to another.`,
      tryIt: {
        title: 'Classify the idea',
        prompt:
          'For each, write the ideation path: (a) adding a magnifier to a medicine strip so old people can read it; (b) inventing a brand-new way to store water without containers; (c) discovering that a kitchen waste dryer also works as a seed dryer.',
      },
      card: [
        'Ideation begins after the POV statement.',
        'Prototype = to test; MVP = minimum features to go to market.',
        'Four paths: problem to solution, revolutionary, derivation, serendipitous discovery.',
        'Derivation improves an existing solution — SCAMPER is its main tool.',
      ],
      quiz: [
        [
          'Improving an existing solution in several ways is called…',
          ['Derivation', 'Revolutionary ideation', 'Serendipitous discovery', 'Empathy mapping'],
          0,
          'Derivation adopts an existing solution and alters it for greater value.',
        ],
        [
          'What is a Minimum Viable Product?',
          ['The minimum features a product needs to be in the market', 'A drawing of the product', 'The most expensive version', 'A list of user complaints'],
          0,
          'The MVP has the minimum structural and functional features to enter the market.',
        ],
        [
          'Finding a solution by accident while working on another problem is…',
          ['Serendipitous discovery', 'Derivation', 'Problem to solution', 'Convergence'],
          0,
          'Serendipity is an unintended discovery.',
        ],
      ],
    },
    {
      id: 'dt-l5-2',
      title: 'SCAMPER: seven ways to improve a solution',
      summary: 'Substitute, Combine, Adjust, Modify, Put to another use, Eliminate, Reverse.',
      simple:
        'SCAMPER is a checklist of seven questions you ask about an existing product: can I swap it, mix it, adjust it, change it, use it elsewhere, remove something, or turn it around?',
      minutes: 11,
      learn: ['Explain each letter of SCAMPER', 'Apply SCAMPER to a real product'],
      body: `SCAMPER generates ideas through **seven pathways**, each starting from an **existing solution** (product or service):

| Letter | Question | Idea type |
|---|---|---|
| **S** — Substitute | What can replace it? | Swap the existing solution for something else. |
| **C** — Combine | What can it be joined with? | Combine it with another effective solution so the result works better. |
| **A** — Adjust | Can the parts be re-balanced? | Change the proportion of its components. |
| **M** — Modify | What can be changed to make it work better? | Modify it for functional effectiveness. |
| **P** — Put to another use | Where else could it help? | Use it to solve other problems too. |
| **E** — Eliminate | What is unnecessary? | Remove superfluous components. |
| **R** — Reverse | Can it be turned into something different? | Turn it into a different, more effective solution — or a re-engineered one for a new audience. |`,
      example: {
        title: 'SCAMPER on sugar-free orange juice',
        text: `A company makes **sugar-free packaged orange juice** for people with impaired glucose tolerance.

- **Substitute:** liquid juice → **dry orange powder**, easy to carry; add water to make a drink.
- **Combine:** orange + **apple juice and cinnamon** to make it more nutritious for this audience.
- **Adjust:** **reduce the fructose** somewhat and add a little more cinnamon.
- **Modify:** a **special package** that keeps the juice cold and protects it from adulteration.
- **Put to another use:** antioxidants from **orange rind** (diosmin, hesperidin) are added to the powder and packed as **capsules** aimed at vein-related problems.
- **Eliminate:** remove **synthetic colours and flavours** to make it safer.
- **Reverse:** sweeten with a safe sweetener, lime and soda for a tangy fizzy taste, pack in a sealed can, and **reposition it as a refreshing drink for teenagers and young adults**.

*Note: any health or medicinal product idea must be tested and approved by the regulatory authority before it is sold — the book makes the same point about prototypes of food and herbal products.*`,
      },
      tryIt: {
        title: 'SCAMPER a pressure cooker',
        prompt: 'Write one idea for each SCAMPER letter for an ordinary pressure cooker, for a user who lives alone and is 75 years old.',
      },
      mistakes: [
        { mistake: 'Using SCAMPER with no user in mind.', fix: 'Each change should make the product better for a specific user\'s problem.' },
      ],
      card: [
        'S Substitute, C Combine, A Adjust, M Modify, P Put to another use, E Eliminate, R Reverse.',
        'SCAMPER always starts from an existing solution.',
        '"Reverse" can turn a product into something new for a new audience.',
        'Health-related ideas need regulatory approval before sale.',
      ],
      quiz: [
        [
          'Removing synthetic colours from a juice is which SCAMPER step?',
          ['Eliminate', 'Substitute', 'Combine', 'Reverse'],
          0,
          'Eliminating superfluous or harmful components.',
        ],
        [
          'Turning liquid juice into a dry powder is…',
          ['Substitute', 'Adjust', 'Modify', 'Put to another use'],
          0,
          'The liquid juice is substituted by dry orange powder.',
        ],
        [
          'Repositioning the juice as a drink for teenagers is an example of…',
          ['Reverse', 'Eliminate', 'Adjust', 'Combine'],
          0,
          'Reverse re-engineers the solution, even for a different target audience.',
        ],
        [
          'Reducing fructose and adding a bit more cinnamon is…',
          ['Adjust', 'Substitute', 'Eliminate', 'Reverse'],
          0,
          'Adjusting the proportion of components.',
        ],
      ],
    },
    {
      id: 'dt-l5-3',
      title: 'Mind mapping and the quality circle',
      summary: 'Branch ideas outward, and improve every idea together.',
      simple:
        'A mind map branches ideas out from one theme, deeper and deeper. In a quality circle, one person shares an idea and everyone else helps make it better — then the next person shares.',
      minutes: 9,
      learn: ['Build a multi-level mind map', 'Run a quality circle'],
      body: `### Mind mapping for ideation
Mind mapping is a tool for **divergent thinking**. Pick a **central theme**, branch out every relevant association, then branch out again from each of those — and keep going.

### Quality circle
The lead facilitator forms a team of **fellow Design Thinkers and members of the target audience**.
1. **One member shares an idea.**
2. The others **think about it together**, analyse it, weigh its **pros and cons**, and **add value** to make it more practical.
3. Then the next member shares an idea, and the circle repeats.

Every member's aim is to **help the others** generate ideas and to **improve the quality of each idea**. It is built on **collaboration and co-creation**.`,
      example: {
        title: 'A mind map for strategic planning (SWOT)',
        text: `Central theme: **SWOT analysis of a future project**.
- Branches: **Strengths, Weaknesses, Opportunities, Threats**.
- From **Threats**: threats related to customers, suppliers, new entrants, product substitutes and competition.
- From **Competition**: product-based competitors and institution-based competitors.
- From **Product competitors**: competition on components, on price, and on advertising and promotion.

Each level opens new, relevant ideas — that is divergent thinking in action.`,
      },
      diagram: {
        title: 'Branching from a central theme',
        mermaid: `flowchart LR
  S((SWOT)) --> St[Strengths]
  S --> W[Weaknesses]
  S --> O[Opportunities]
  S --> T[Threats]
  T --> Tc[Customers]
  T --> Ts[Suppliers]
  T --> Tn[New entrants]
  T --> Tp[Substitutes]
  T --> Tco[Competition]
  Tco --> Pc[Product-based]
  Tco --> Ic[Institution-based]
  Pc --> Pr[Price]
  Pc --> Ad[Advertising]
  Pc --> Co[Components]`,
      },
      tryIt: {
        title: 'Run a 15-minute quality circle',
        prompt:
          'With 3–4 people, topic "make our street safer at night". Each person shares one idea; the others must add one improvement each before moving on. Note which idea improved the most.',
      },
      card: [
        'Mind map: central theme → branches → sub-branches (divergent thinking).',
        'Quality circle: one shares, others analyse and add value, then rotate.',
        'Quality circles include target-audience members — co-creation.',
      ],
      quiz: [
        [
          'In a quality circle, after one member shares an idea, the others…',
          ['Analyse it and add value to it', 'Vote to reject it immediately', 'Ignore it and share their own', 'Write it down for the manager'],
          0,
          'Members collectively analyse, weigh pros and cons and add value.',
        ],
        [
          'Who should be part of a quality circle in Design Thinking?',
          ['Fellow Design Thinkers and members of the target audience', 'Only senior managers', 'Only competitors', 'Only the marketing team'],
          0,
          'The book includes associate Design Thinkers and target-audience members.',
        ],
      ],
    },
    {
      id: 'dt-l5-4',
      title: 'Six Thinking Hats',
      summary: 'Six groups, six roles: create, feel, reason, challenge, add, integrate.',
      simple:
        'Split people into six groups wearing six colours of hats. One group suggests an idea, one says how it feels, one gives reasons it works, one points out problems, one adds new ideas, and one brings it all together.',
      minutes: 10,
      learn: ['Name the role of each hat', 'Explain how the method uses both divergent and convergent thinking'],
      body: `The facilitator creates **six groups**, each mixing Design Thinkers and target-audience members. Each group "wears" one hat:

| Hat | Role |
|---|---|
| ⚪ **White** | **Creator** — presents a new, unbiased idea. |
| 🔴 **Red** | **Emotional validation** — supports the idea with feelings. |
| 🟡 **Yellow** | **Rational validation** — supports the idea with logic. |
| ⚫ **Black** | **Contra-thinker** — challenges the idea with counter-logic. |
| 🟢 **Green** | **Value-addition** — adds new ideas to improve it. |
| 🔵 **Blue** | **Integrator** — collects all inputs, combines their essence and forms an **integrated view**. |

The method creates **many different viewpoints** (divergent thinking) and then **integrates** them into one idea (convergent thinking).`,
      example: {
        title: 'Orange juice for diabetic patients',
        text: `- ⚪ **White:** Orange juice without added sugar can be a nutritious drink for diabetic patients.
- 🔴 **Red:** Patients will love its tangy taste and fragrance.
- 🟡 **Yellow:** Its vitamin C and flavonoids can support immunity, which matters for diabetic patients.
- ⚫ **Black:** Its natural fructose raises the glycaemic index — replace it with something safer, like watermelon juice.
- 🟢 **Green:** Dilute it with green apple juice and cinnamon to make it safer and more nutritious.
- 🔵 **Blue (integrated view):** Orange juice concentrate, **diluted with green apple juice and cinnamon**, keeps the taste and the immunity benefit while **reducing the fructose** — a better drink for this audience.`,
      },
      tryIt: {
        title: 'Wear the six hats',
        prompt:
          'Idea: "Every railway station should have a free wheelchair helper desk." Write one line for each hat. Then write the Blue Hat integrated view.',
      },
      mistakes: [
        { mistake: 'Treating the Black Hat as negativity to be avoided.', fix: 'The Black Hat\'s counter-logic exposes real risks; the Blue Hat uses it to improve the final idea.' },
      ],
      card: [
        'White creates, Red feels, Yellow reasons, Black challenges, Green adds, Blue integrates.',
        'Groups mix Design Thinkers and target-audience members.',
        'Six Hats uses divergent and convergent thinking together.',
      ],
      quiz: [
        [
          'Which hat brings all the inputs together into an integrated view?',
          ['Blue', 'Black', 'White', 'Green'],
          0,
          'The Blue Hat group is the integrator.',
        ],
        [
          'Which hat challenges the idea with counter-logic?',
          ['Black', 'Yellow', 'Red', 'Green'],
          0,
          'The Black Hat is the contra-thinker.',
        ],
        [
          'Which hat supports the idea with emotion?',
          ['Red', 'Yellow', 'Blue', 'White'],
          0,
          'Red is the emotive validation partner.',
        ],
        [
          'In the orange juice example, what did the integrated view recommend?',
          ['Dilute the concentrate with green apple juice and cinnamon', 'Stop selling orange juice', 'Add more sugar', 'Sell only watermelon juice'],
          0,
          'Dilution keeps taste and benefits while reducing fructose.',
        ],
      ],
    },
    {
      id: 'dt-l5-5',
      title: 'Building prototypes: low and high fidelity',
      summary: 'Why prototypes are made, what can go wrong, and choosing the right fidelity.',
      simple:
        'A prototype is a cheap, early, small version of your product. Users try it, you see what does not work or is hard to use, and you fix it fast. Sketches are cheap; working samples cost more but teach more.',
      minutes: 11,
      learn: [
        'Explain functional vs operational problems',
        'List the benefits of prototyping',
        'Compare low- and high-fidelity prototypes, with pros and cons',
      ],
      body: `A **prototype** is an **early, inexpensive, scaled-down version** of a product. A sample of users tests it to find two kinds of problem:

| Functional problem | Operational problem |
|---|---|
| The prototype does **not meet the need** or solve the problem. | Users **cannot operate it properly**. |

The team records the problems and users' experiences, then **re-engineers quickly** to remove problems, improve usability and increase effectiveness. User-endorsed prototypes then become products.

### Why prototype?
- It lets the team **validate their assumptions**.
- It gives product developers data on **technical usability, functional effectiveness and operational ease**.
- It shows whether the solution really meets the **needs in the problem statement**.

### Low fidelity
Incomplete models, storyboards, sketches, drawings, or static screens of a digital product — no moving parts.
- ✅ **Quick and cheap** — changes and new versions are easy.
- ✅ **Any team can make one**, whatever their experience.
- ❌ Tests only **looks and physical features** (colour, shape, pattern).
- ❌ Cannot test **technical usability or functional effectiveness**.

### High fidelity
Structured models — **tangible** for physical products, **interactive** for digital ones.
- ✅ Users get **concrete experience**.
- ✅ Tests **technical usability, operational ease and functional effectiveness**.
- ❌ **Costs more** — so talk to users more about its features *before* building it.`,
      example: {
        title: 'High-fidelity prototypes from the book',
        text: `- Concrete sanitary units with innovative features
- Engines that run on low-voltage electricity
- Small packets of healthy food, organic fertiliser or herbal medicine — **after regulatory approval**
- Interactive apps with the core features working
- 3-D virtual-reality models of low-cost houses, sewage systems and bio-gas plants`,
      },
      tryIt: {
        title: 'Choose the fidelity',
        prompt:
          'You are designing a medicine-reminder box for elderly people. What would you show in a low-fidelity prototype? What must a high-fidelity prototype let them do? List three things you would ask users before spending money on the high-fidelity version.',
      },
      card: [
        'Prototype = early, cheap, scaled-down version for testing.',
        'Functional problem: does not solve the need. Operational problem: hard to operate.',
        'Low fidelity: fast and cheap, tests looks only.',
        'High fidelity: tests usability and effectiveness, costs more — consult users first.',
      ],
      quiz: [
        [
          'Users cannot operate a prototype properly. This is a…',
          ['Operational problem', 'Functional problem', 'Branding problem', 'Stakeholder problem'],
          0,
          'Operational problems are about users not being able to operate it.',
        ],
        [
          'What can a low-fidelity prototype NOT test?',
          ['Functional effectiveness', 'Colour', 'Shape', 'Pattern'],
          0,
          'Low-fidelity prototypes cannot check technical usability or effectiveness.',
        ],
        [
          'Why should teams talk more with users before building a high-fidelity prototype?',
          ['High-fidelity prototypes cost more', 'Users dislike sketches', 'It is required by law', 'Low fidelity is not allowed'],
          0,
          'Because of the higher cost, features should be discussed first.',
        ],
      ],
    },
  ],
  [
    ['Ideation begins after which statement is framed?', ['Point of View', 'Brand position', 'Sprint goal', 'Financial plan'], 0, 'Ideation starts after the POV statement.', 'easy'],
    ['In SCAMPER, "P" stands for…', ['Put to another use', 'Price', 'Prototype', 'Promote'], 0, 'P = put to another use.', 'easy'],
    ['Combining orange juice with apple juice and cinnamon is…', ['Combine', 'Eliminate', 'Reverse', 'Substitute'], 0, 'Joining with another solution is Combine.', 'easy'],
    ['Which Six Thinking Hats colour creates the initial idea?', ['White', 'Blue', 'Green', 'Red'], 0, 'The White Hat group is the creator.', 'easy'],
    ['Which Six Thinking Hats colour adds new ideas to improve the proposal?', ['Green', 'Black', 'Yellow', 'Red'], 0, 'Green is the value-addition partner.', 'medium'],
    ['A quality circle is characterised by…', ['Collaboration and co-creation', 'Competition between members', 'One leader deciding alone', 'Silent individual work'], 0, 'The book describes it as collaborative co-creation.', 'medium'],
    ['Which is an advantage of low-fidelity prototypes?', ['Quick and inexpensive to change', 'They test technical usability', 'Users can operate them fully', 'They need no ideas'], 0, 'They are fast and cheap.', 'easy'],
    ['A prototype that does not satisfy the user\'s need has a…', ['Functional problem', 'Operational problem', 'Branding problem', 'Pricing problem'], 0, 'Functional problems are about not meeting the need.', 'medium'],
    ['Creating a completely new, never-seen concept through research is…', ['Revolutionary ideation', 'Derivation', 'Serendipity', 'Elimination'], 0, 'Revolutionary ideation creates exclusive, new concepts.', 'medium'],
    ['Why does Six Thinking Hats use both divergent and convergent thinking?', ['It generates many viewpoints and then integrates them', 'It avoids all disagreement', 'It only lists problems', 'It skips user input'], 0, 'Diverse inputs are integrated by the Blue Hat.', 'hard'],
  ]
);
