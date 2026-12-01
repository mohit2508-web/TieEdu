// Module 8 — Design Thinking in branding and marketing communication (book Unit 8, pp. 50-56).
import { dtModule } from './helpers';

export const module8 = dtModule(
  8,
  'Branding and Marketing Communication',
  'How user insight shapes brand positioning, six positioning strategies with Indian examples, and AIDA, the hierarchy of effects and the two routes of persuasion.',
  [
    {
      id: 'dt-l8-1',
      title: 'Brand positioning and the Design Thinker\'s role',
      summary: 'What positioning is, and why the people who studied users should guide it.',
      simple:
        'Brand positioning is the special place a product holds in a customer\'s mind. Design Thinkers know users best, so their insight helps the marketing team present the product in a way that makes sense and feels right to users.',
      minutes: 8,
      learn: ['Define brand positioning (Philip Kotler)', 'Explain how Design Thinking influences positioning'],
      body: `**Philip Kotler** defines brand positioning as:

> "The act of designing the company's offering and image to occupy a **distinctive place in the mind** of the target market."

In simple terms, positioning shows **what makes a brand different** from competitors and gives it a **competitive edge**. It is about how customers **perceive** those special features. A positioning strategy creates **rational and emotional associations** in customers' minds, so they see the brand in a human way.

### Where Design Thinking comes in
Design Thinkers build the **foundation** of the product: prototypes based on users' problems, needs, likings, cultural fit, comfort and affordability. So they understand users' **thinking and behaviour**, **social and cultural** features, and **economic** situation.

- The **product development team** builds the product following their directions.
- The **marketing team** also follows their directions and positions the product so it appeals to users' **reason and emotion**.

Design Thinkers are **not marketers** — but their experience-based insight about users is extremely valuable for both positioning and marketing communication.`,
      card: [
        'Kotler: positioning = a distinctive place in the target market\'s mind.',
        'Positioning creates rational and emotional associations.',
        'Design Thinkers know users\' behaviour, culture and economics.',
        'They are not marketers, but their insight guides positioning and communication.',
      ],
      quiz: [
        [
          'According to Philip Kotler, brand positioning aims to occupy a distinctive place in…',
          ['The mind of the target market', 'The supermarket shelf', 'The company\'s balance sheet', 'The factory'],
          0,
          'Positioning is about a distinctive place in the target market\'s mind.',
        ],
        [
          'Why can Design Thinkers help the marketing team?',
          ['They deeply understand users\' needs, emotions and culture', 'They are trained advertisers', 'They set the company\'s prices alone', 'They manage the factory'],
          0,
          'Their experience-driven insight about users is valuable to marketers.',
        ],
      ],
    },
    {
      id: 'dt-l8-2',
      title: 'Six ways to position a brand',
      summary: 'Characteristics, price–quality, benefit, multiple uses, prestige and competitor positioning.',
      simple:
        'A brand can stand out for what it contains, for good value, for the benefit it gives, for its many uses, for luxury, or for being better than a rival.',
      minutes: 11,
      learn: ['Name and explain six positioning strategies', 'Recognise each strategy in real brands'],
      body: `| Strategy | The brand is associated with… |
|---|---|
| **Characteristics-based** | Specific **features or ingredients** that drive the decision to buy. |
| **Price-based (price–quality)** | **Competitive pricing** — not always the lowest, but the **most affordable option** for the features offered. |
| **Benefit-based** | A **beneficial effect** on the user. |
| **Diversified usage-based** | **Many uses** in customers' daily lives. |
| **Prestige-based** ("royal grace") | **High quality and prestige**, matching affluent lifestyles; price is often irrelevant. |
| **Competitor-based** | **Advantages over competitors**, showing originality and difference. |`,
      example: {
        title: 'Indian and global brands, as described in the book',
        text: `- **Characteristics:** Vicco Turmeric (natural turmeric and sandal, not a chemical cosmetic); Complan (100% milk protein, 23 nutrients); Pears (pure glycerine); Boroline (boric acid and zinc oxide antiseptic); Real juice (made from real fruit); Heinz ketchup (pure tomatoes, no colours or preservatives).
- **Price–quality:** **Nirma**, launched by Karsanbhai Patel in the late 1970s, was a product of **frugal engineering** — focused on cleaning power with low packaging cost. Low price plus good function let it overtake the market leader, Surf.
- **Benefit:** Eno (relief from acidity in seconds); Horlicks (taller, sharper, stronger children); Lifebuoy (protection from germs).
- **Multiple uses:** Amulya (whitener for tea and coffee, and an ingredient in Indian sweets); Promise toothpaste (cleaning teeth and easing gum pain with clove oil); Dabur Honey (sweetener and immunity).
- **Prestige:** Titan Raga; Giorgio Armani; Amedei Porcelana chocolate.
- **Competitor:** Sprite ("genuine thirst quencher", calling others' claims puffery); Hyundai Santro's **"Tall Boy"** campaign against the low Maruti Zen — Maruti answered with the taller **Wagon R**, and the "Tall Boy" claim lost its force.`,
      },
      tryIt: {
        title: 'Position a frugal product',
        prompt:
          'Take the low-cost sprayer from Module 6. Write one positioning line for three different strategies (price–quality, benefit, competitor). Which suits small farmers best, and why?',
      },
      mistakes: [
        { mistake: 'Choosing prestige positioning for a product designed for low-income users.', fix: 'Positioning must match the users the product was designed for — the Design Thinker\'s research shows who they are.' },
      ],
      card: [
        'Characteristics, price–quality, benefit, multiple uses, prestige, competitor.',
        'Nirma shows frugal engineering plus price–quality positioning.',
        'Competitor positioning can backfire when the rival responds (Santro vs Wagon R).',
      ],
      quiz: [
        [
          'Horlicks promising "taller, sharper, stronger" children is…',
          ['Benefit-based positioning', 'Prestige positioning', 'Competitor positioning', 'Characteristics positioning'],
          0,
          'It associates the product with a beneficial effect.',
        ],
        [
          'Nirma\'s rise is an example of…',
          ['Price–quality positioning built on frugal engineering', 'Prestige positioning', 'Diversified usage', 'Competitor puffery'],
          0,
          'Low price and high functionality made it outpace Surf.',
        ],
        [
          'Promise toothpaste being used for cleaning teeth and easing gum pain is…',
          ['Diversified usage-based positioning', 'Prestige positioning', 'Price positioning', 'Competitor positioning'],
          0,
          'Multiple uses in daily life.',
        ],
        [
          'Why did the Santro "Tall Boy" campaign lose its force?',
          ['Maruti launched the taller Wagon R', 'Hyundai stopped making cars', 'Zen became cheaper', 'It was never advertised'],
          0,
          'The competitor answered with an even taller car.',
        ],
      ],
    },
    {
      id: 'dt-l8-3',
      title: 'Marketing communication: AIDA, hierarchy of effects and persuasion',
      summary: 'Step-by-step models for moving customers from awareness to purchase, using user insight.',
      simple:
        'Customers move step by step: they notice a product, get interested, want it, then buy. Marketers use what Design Thinkers learned about users at every step. Logical buyers want facts and value; emotional buyers trust people they admire.',
      minutes: 11,
      learn: ['Explain the AIDA model', 'Explain the hierarchy of effects', 'Compare central and peripheral routes of persuasion'],
      body: `### AIDA model
| Stage | What marketers do |
|---|---|
| **Awareness** | Tell potential customers a new product has launched. |
| **Interest** | Show that it will meet their needs and solve their problems. |
| **Desire** | Demonstrate the product and share **testimonials** proving it works. |
| **Action** | Reassure customers about the benefits of buying and about **after-sales service**. |

### Hierarchy of effects
| Stage | What marketers do (using Design Thinkers' research) |
|---|---|
| **Awareness** | Short audio-visual ads so people know the product exists. |
| **Knowledge** | A detailed e-brochure: composition, testimonials, value, usage, licences. |
| **Liking** | Highlight aspects that **appeal to emotions** and build fondness. |
| **Preference** | Highlight features that help customers **compare** it with similar products and see why it is better. |
| **Conviction** | Show testimonials and awards to build **goodwill**. |
| **Purchase** | Stress **durability, effectiveness and user-friendliness**. |

### Two routes of persuasion
| Route | Customer type | Design Thinking-driven approach |
|---|---|---|
| **Central route** | **Rational** customers | Explain the **value proposition** with **price–quality positioning**. |
| **Peripheral route** | **Emotional** customers | Build trust through **endorsements by influencers and opinion leaders**. |`,
      diagram: {
        title: 'AIDA',
        mermaid: `flowchart LR
  A[Awareness] --> I[Interest] --> D[Desire] --> Ac[Action]`,
      },
      tryIt: {
        title: 'Plan the messages',
        prompt:
          'For the flower farmers\' app, write one message for each AIDA stage aimed at farmers aged 40–65. Then say whether you would use the central or peripheral route for them, and why.',
      },
      card: [
        'AIDA: awareness, interest, desire, action.',
        'Hierarchy of effects: awareness, knowledge, liking, preference, conviction, purchase.',
        'Central route: facts and value for rational buyers.',
        'Peripheral route: trusted endorsers for emotional buyers.',
      ],
      quiz: [
        [
          'In AIDA, testimonials and demonstrations mainly build…',
          ['Desire', 'Awareness', 'Action', 'Knowledge'],
          0,
          'Demonstrations and testimonials create a strong desire to buy.',
        ],
        [
          'A detailed e-brochure belongs to which hierarchy-of-effects stage?',
          ['Knowledge', 'Awareness', 'Liking', 'Purchase'],
          0,
          'The knowledge stage gives detailed product information.',
        ],
        [
          'Influencer endorsements are used in the…',
          ['Peripheral route, for emotional customers', 'Central route, for rational customers', 'Awareness stage only', 'Product re-engineering'],
          0,
          'Emotional customers are persuaded through endorsements.',
        ],
      ],
    },
  ],
  [
    ['Who defined brand positioning as designing an offering to occupy a distinctive place in the target market\'s mind?', ['Philip Kotler', 'Tim Brown', 'Claude Lévi-Strauss', 'Edward de Bono'], 0, 'Philip Kotler.', 'easy'],
    ['Highlighting a product\'s ingredients is…', ['Characteristics-based positioning', 'Prestige positioning', 'Competitor positioning', 'Usage positioning'], 0, 'Positioning on features or characteristics.', 'easy'],
    ['Prestige positioning relies mainly on…', ['High quality and status', 'Lowest price', 'Multiple uses', 'Comparison with rivals'], 0, 'Royal grace: quality and prestige.', 'easy'],
    ['Price-based positioning means…', ['Being the most affordable option for the benefits offered', 'Always the lowest price', 'Luxury pricing', 'Free products'], 0, 'Not necessarily the lowest price.', 'medium'],
    ['The four stages of AIDA are…', ['Awareness, interest, desire, action', 'Ask, inform, decide, act', 'Analyse, ideate, design, apply', 'Aim, identify, develop, assess'], 0, 'AIDA.', 'easy'],
    ['Which stage of the hierarchy of effects helps customers compare with similar products?', ['Preference', 'Awareness', 'Knowledge', 'Liking'], 0, 'Preference highlights comparative superiority.', 'medium'],
    ['The central route of persuasion targets…', ['Rational customers with value and price–quality', 'Emotional customers with celebrities', 'Only children', 'Only competitors'], 0, 'Central route = rational.', 'medium'],
    ['Eno\'s promise of quick relief from acidity is…', ['Benefit-based positioning', 'Characteristics positioning', 'Prestige positioning', 'Diversified usage'], 0, 'A beneficial effect.', 'easy'],
    ['Why are Design Thinkers\' inputs useful to marketers even though they are not marketers?', ['Their research reveals users\' thoughts, emotions, needs and problems', 'They write the ads', 'They own the brand', 'They set the budget'], 0, 'Experience-driven insight about end users.', 'hard'],
    ['In the hierarchy of effects, showing awards and testimonials builds…', ['Conviction', 'Awareness', 'Knowledge', 'Liking'], 0, 'Conviction establishes goodwill.', 'hard'],
  ]
);
