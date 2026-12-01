// Module 9 — Product re-engineering and brand repositioning (book Unit 9, pp. 57-66).
import { dtModule } from './helpers';

export const module9 = dtModule(
  9,
  'Re-engineering Products and Repositioning Brands',
  'How Design Thinking uncovers hidden needs, changes the product and changes how people see it — with cases from Maggi to T20 cricket.',
  [
    {
      id: 'dt-l9-1',
      title: 'What brand repositioning is — and the Maggi comeback',
      summary: 'Changing the product and its place in people\'s minds after a crisis.',
      simple:
        'Repositioning means changing how people see a brand. Design Thinkers find what customers secretly want; the product team changes the product, and the marketing team tells people about the new, better version.',
      minutes: 9,
      learn: ['Define brand repositioning', 'Explain how re-engineering and repositioning work together', 'Retell the Maggi case'],
      body: `**Brand repositioning** means **adjusting, overhauling or restructuring how the target audience perceives** a product or service, to raise its **rational and emotional appeal**. The aim is to reshape the associations people hold, so they see the brand as a more **viable and attractive** option.

It usually works by highlighting either:
- the **re-engineering** of the product, or
- **stronger, more practical uses** of the product — more viable, affordable and useful.

### Design Thinking's role
Design Thinking helps companies discover the **latent (hidden) needs and expectations** of the audience. Then practitioners help:
- the **product team** re-engineer the product — **adding desirable features** and **removing harmful components**; and
- the **marketing team** reposition the brand to meet those hidden needs.

The result: **stronger psychological attachment** to the repositioned brand.`,
      example: {
        title: 'Maggi: "Taste Bhi, Health Bhi"',
        text: `Maggi noodles had been positioned on **instant cooking and taste** ("Fast to Cook, Good to Eat").

**Crisis (2015):** the **Food Safety and Standards Authority of India (FSSAI)** banned sale and production in certain states after tests reported excess **lead** and the presence of **MSG** in some samples. The image suffered and sales fell sharply.

**Re-engineering:** strict quality and safety measures across manufacturing; lead and MSG levels **reduced significantly**; **lower sodium**, more natural ingredients and **whole-grain** options.

**Repositioning:** from "fast and tasty" to **healthy and safe food**, aimed at health-conscious customers — with the message **"Taste Bhi, Health Bhi"** (taste *and* health).`,
      },
      card: [
        'Repositioning changes how the audience perceives a brand.',
        'Design Thinking finds latent needs; product team re-engineers; marketing repositions.',
        'Re-engineering adds desirable features and removes harmful components.',
        'Maggi: crisis → safer, healthier product → "Taste Bhi, Health Bhi".',
      ],
      quiz: [
        [
          'Brand repositioning mainly changes…',
          ['How the target audience perceives the brand', 'The company\'s office address', 'The factory machines only', 'The CEO'],
          0,
          'It restructures the brand\'s perception in the audience\'s mind.',
        ],
        [
          'Maggi\'s new message after re-engineering was…',
          ['Taste Bhi, Health Bhi', 'Fast to Cook, Good to Eat', 'Tall Boy', 'Taller, Sharper, Stronger'],
          0,
          '"Taste Bhi, Health Bhi" — both taste and health.',
        ],
        [
          'What does Design Thinking contribute first in repositioning?',
          ['Identifying latent needs and expectations of the audience', 'Designing the logo', 'Cutting the price', 'Hiring celebrities'],
          0,
          'It helps identify hidden needs and expectations.',
        ],
      ],
    },
    {
      id: 'dt-l9-2',
      title: 'Healthier and more personal: re-engineering cases',
      summary: 'Quaker Oats, baked apple chips, Zandu Chyavanprash with jaggery, and Margo soap.',
      simple:
        'Companies changed what went into their products to suit what people wanted — more choice of taste, healthier snacks, natural sweeteners, nicer soaps — and then told customers about it in a new way.',
      minutes: 10,
      learn: ['Analyse four re-engineering cases', 'Spot the latent need behind each change'],
      body: `In each case below, ask yourself: **what hidden need did the company discover**, what did it **change in the product**, and how did it **change the message**?`,
      example: {
        title: 'Four cases from the book',
        text: `**Quaker Oats (PepsiCo) — "Single Oats, Many Tastes":** a plain oats pack with two flavour sachets — **Homestyle Masala** and **Tangy Tomato** — so customers choose their own taste.

**Baked apple chips (PepsiCo):** potato chips are tasty but contain sodium and fat, so health-conscious people avoid them. **Baked apple-and-cinnamon chips** with zero trans-fat, zero sodium and zero cholesterol were positioned as **nutritious and delicious** for health-conscious buyers — while potato chips continue for everyone else.

**Zandu Chyavanprash Avaleha → with Jaggery:** originally a 39-herb product for digestive and respiratory health. The new version has **no refined sugar, only jaggery**. Logic: jaggery is rich in **iron**, amla (gooseberry) is rich in **vitamin C**, and vitamin C helps iron absorption — so it was repositioned as natural care for **anaemia**, as well as for digestion and breathing.

**Margo soap (Jyothy Laboratories):** first made only with **neem** as a no-frills **medicinal soap** — a frugal product. Re-engineered: original neem with **vitamin E**, plus three variants (neem–aloe vera–jasmine, neem–honey–lemon, neem–almond oil–rose), better packaging and floral fragrance. Repositioned from **medicinal** to **skincare and beautification**.`,
      },
      tryIt: {
        title: 'Find the latent need',
        prompt: 'For each of the four cases, write in one line the hidden need the company discovered. Then think of one product in your kitchen and suggest a re-engineering + repositioning for it.',
      },
      card: [
        'Quaker: personal choice of flavour.',
        'Apple chips: a healthy snack for health-conscious buyers, alongside regular chips.',
        'Zandu with jaggery: iron + vitamin C → repositioned for anaemia care.',
        'Margo: from medicinal soap to skincare and beauty.',
      ],
      quiz: [
        [
          'Why was Zandu Chyavanprash with jaggery repositioned for anaemia?',
          ['Jaggery gives iron and amla\'s vitamin C helps absorb it', 'It became cheaper', 'It contained refined sugar', 'It was sold only to athletes'],
          0,
          'Iron from jaggery plus vitamin C from amla supports haemoglobin.',
        ],
        [
          'Margo soap was repositioned from medicinal soap to…',
          ['Skincare and beautification', 'Laundry detergent', 'Hand sanitiser', 'Baby food'],
          0,
          'The variants and fragrance moved it to skincare and beauty.',
        ],
        [
          'Quaker Oats\' two sachets gave customers…',
          ['Freedom to choose their own flavour', 'A lower price', 'A bigger pack', 'Free delivery'],
          0,
          'Customers mix the preferred powder to their taste.',
        ],
      ],
    },
    {
      id: 'dt-l9-3',
      title: 'Moving into a better market: T20, Limca Sportz, Moov',
      summary: 'Using empathy to find where a product can win — sometimes by creating a new game.',
      simple:
        'Sometimes the smartest move is to change who the product is for. Cricket became T20 after organisers asked fans which parts they enjoyed. Limca became a sports drink. Moov became the backache cream for women.',
      minutes: 11,
      learn: ['Explain how empathy research created T20 cricket', 'Explain how repositioning moved Limca Sportz and Moov out of crowded markets'],
      body: `When a market is **crowded**, re-engineering plus repositioning can move a product to a **less crowded, better-fitting** space — the result of listening carefully to people.`,
      example: {
        title: 'Three cases from the book',
        text: `**T20 cricket (England and Wales Cricket Board):** In the early 2000s even 50-over one-day matches were losing appeal. Many people found football faster and more exciting; poorer people saw cricket as a game for the elite; young people saw it as a game for older people.
**Stuart Robertson**, the ECB's marketing executive, talked frankly with ordinary fans, especially football lovers. They enjoyed the **first 15 overs** (aggressive opening batting) and the **last 5 overs** (all-out scoring), but lost interest in **overs 16–45**, when batters play safely for singles and doubles.
**Re-engineering:** a **20-over match** that keeps only the exciting temperament of those 15 + 5 overs. **Repositioning:** a thrilling, joyful, entertaining game — **T20 cricket**.

**Limca Sportz (Coca-Cola):** Limca, a lime-lemon non-cola thirst quencher (bought from Parle Bisleri in 1992), competed in a crowded market — even with Coca-Cola's own Sprite. The extension **Limca Sportz** was re-engineered as a **non-carbonated, fruit-based rehydration drink** with 5% lemon juice, sodium and potassium chloride, calcium, magnesium and antioxidants, for people who sweat heavily, especially sportspeople. It moved into the **sports and energy drink** market, where the book reports it holds the **second-largest share** after Gatorade.

**Moov (Reckitt Benckiser):** first positioned as an all-purpose pain-relief ointment, in a crowded market led by Iodex. Research found that **about 80% of women's aches are backaches**, so Moov was repositioned as a **specialist backache remedy for women** — a much less competitive segment.

**A start-up medicine:** a vitamin C + diosmin + hesperidin medicine was launched for haemorrhoids, a saturated market. After study with pharmaceutical engineers, it was repositioned as an **antioxidant supplement for cardiovascular wellness**, improving its standing. (Medicines must always be used as advised by a doctor.)`,
      },
      diagram: {
        title: 'How T20 was designed',
        mermaid: `flowchart LR
  P[Fans losing interest] --> E[Talk to fans]
  E --> I["Insight: overs 1-15 and 46-50 exciting,<br/>16-45 boring"]
  I --> R[Re-engineer: 20 overs]
  R --> Pos[Reposition: thrilling entertainment]`,
      },
      tryIt: {
        title: 'Find a less crowded space',
        prompt: 'Pick a product in a crowded market (e.g. hair oil, notebooks). Using empathy, imagine one specific group whose need is not met. Describe the re-engineering and the new positioning for them.',
      },
      card: [
        'T20: fans enjoyed only the first 15 and last 5 overs → a 20-over game.',
        'Limca Sportz: from crowded thirst quenchers to sports rehydration.',
        'Moov: from all-purpose ointment to backache care for women.',
        'Repositioning can move a product into a less crowded market.',
      ],
      quiz: [
        [
          'Which overs did fans say they lost interest in during 50-over matches?',
          ['Overs 16 to 45', 'Overs 1 to 15', 'Overs 46 to 50', 'All of them'],
          0,
          'Batters played defensively in the middle overs.',
        ],
        [
          'Limca Sportz moved into which market?',
          ['Sports and energy drinks', 'Cola drinks', 'Bottled water', 'Fruit jams'],
          0,
          'It was re-engineered as a rehydration drink for sportspeople.',
        ],
        [
          'What insight led to Moov\'s repositioning?',
          ['About 80% of women\'s aches are backaches', 'Men prefer creams', 'Ointments were too cheap', 'Iodex left the market'],
          0,
          'It became a backache specialist for women.',
        ],
      ],
    },
  ],
  [
    ['Brand repositioning aims to increase a brand\'s…', ['Rational and emotional appeal', 'Factory size', 'Tax liability', 'Number of employees'], 0, 'It enhances rational-emotive appeal.', 'easy'],
    ['Re-engineering in Design Thinking means…', ['Adding desirable features and removing harmful components', 'Only changing the advertisement', 'Closing the product line', 'Raising the price'], 0, 'The product itself is changed.', 'easy'],
    ['Which authority banned Maggi in certain states in 2015?', ['FSSAI', 'RBI', 'ICAR', 'SEBI'], 0, 'The Food Safety and Standards Authority of India.', 'medium'],
    ['Baked apple chips were aimed at…', ['Health-conscious customers', 'Only children', 'Only athletes', 'Restaurants'], 0, 'Zero trans-fat, sodium and cholesterol for health-conscious buyers.', 'easy'],
    ['Who led the research that created T20 cricket?', ['Stuart Robertson of the ECB', 'Tim Brown', 'Philip Kotler', 'Karsanbhai Patel'], 0, 'The ECB marketing executive.', 'medium'],
    ['Zandu Chyavanprash with jaggery removed which ingredient?', ['Refined sugar', 'Amla', 'Herbs', 'Honey'], 0, 'No refined sugar, only jaggery.', 'medium'],
    ['Margo was originally positioned as…', ['A medicinal soap', 'A beauty soap', 'A detergent', 'A baby soap'], 0, 'Neem-based medicinal soap.', 'easy'],
    ['Why did Limca Sportz reduce rivalry with Sprite?', ['It moved to a different market segment', 'Sprite was discontinued', 'They merged', 'It cost more'], 0, 'Repositioning removed direct intra-company rivalry.', 'hard'],
    ['What is common to the T20, Limca Sportz and Moov cases?', ['Empathy-based insight moved the product to a better-fitting market', 'They all lowered prices', 'They all used celebrities', 'They all changed the logo only'], 0, 'Each repositioned based on audience insight.', 'hard'],
    ['A "latent need" is…', ['A hidden need customers may not state directly', 'A need the company invents', 'A legal requirement', 'A cost'], 0, 'Latent = hidden.', 'medium'],
  ]
);
