// Module 11 — Internationally acclaimed humanitarian Design Thinking initiatives (book Unit 11, pp. 84-95).
import { dtModule } from './helpers';

export const module11 = dtModule(
  11,
  'Humanitarian Design Around the World',
  'Eight acclaimed initiatives — digital health, water, light, sanitation, micro-credit, fair cocoa and Kangaroo Mother Care.',
  [
    {
      id: 'dt-l11-1',
      title: 'Designing digital health care',
      summary: 'Omada Health for chronic conditions, and IDEO\'s digital resource for youth mental-health workers.',
      simple:
        'Designers visited patients at home and found no service fitted their daily lives, so they built online care with personal coaches. Another team built an easy online toolkit so mental-health workers could help many more young people.',
      minutes: 10,
      learn: ['Analyse two digital-health cases', 'Explain how design closed the gap between people seeking and receiving support'],
      body: `Both cases start with **empathy** in people's real lives — at home, at work — and end with a **digital service** that reaches far more people than before.`,
      example: {
        title: 'Two cases from the book',
        text: `**Omada Health (Sean Duffy and Adrian James):** IDEO reports that about **60% of US adults live with a chronic condition** and that diabetes is among the most expensive. Designers met people with **pre-diabetes and metabolic disease in their homes**; they said **no product or service fitted the realities of their daily lives**.
**Solution:** a **virtual, integrated care service** — clinical care plans delivered with digital tools and **one-to-one personalised coaching**, for pre-diabetes, diabetes, hypertension, joint and muscle health, and behavioural health. **Outcome:** patients followed the plans and their health improved.

**Digital resource for mental-health practitioners (IDEO):** During the pandemic, mental-health problems among children and young people rose sharply, driven by **job loss, social isolation and uncertainty**. Practitioners were overworked and could not reach so many patients spread over large areas or handle such a variety of problems.
**Solution:** an **integrated digital resource** — online resources, courses, templates, expert advice, strategies for delivering care digitally, and guidance for scaling up — all **easy to use**. **Outcome:** practitioners gained knowledge and skills, offered digital services to many more young people over a wider area, and **narrowed the gap between "patients seeking support" and "patients receiving support"**.`,
      },
      tryIt: {
        title: 'Where does the service fail daily life?',
        prompt: 'Think of a health service someone in your family uses (e.g. diabetes check-ups). List three ways it does not fit their daily life. Sketch one digital or human service that would fit better.',
      },
      card: [
        'Omada: home visits revealed no service fit daily life → virtual care + personal coaching.',
        'IDEO: equip practitioners with an easy digital resource to reach more young people.',
        'Good design narrows the gap between people seeking and receiving support.',
      ],
      quiz: [
        [
          'What did people with pre-diabetes tell Omada\'s designers?',
          ['No product or service fitted their daily lives', 'They wanted more hospital visits', 'They were satisfied', 'They wanted cheaper medicines only'],
          0,
          'They said nothing met the realities of their daily lives.',
        ],
        [
          'Whom did IDEO\'s mental-health resource mainly empower?',
          ['Mental-health practitioners', 'Hospital owners', 'Pharmaceutical firms', 'Teachers only'],
          0,
          'It equipped practitioners with content and methods.',
        ],
      ],
    },
    {
      id: 'dt-l11-2',
      title: 'Water, light and sanitation',
      summary: 'The Hippo Water Roller, Liter of Light and the waterless SavvyLoo toilet.',
      simple:
        'Simple ideas changed hard daily chores: rolling water home in a big drum instead of carrying it on the head, lighting homes with a plastic bottle of water, and a toilet that needs no water.',
      minutes: 11,
      learn: ['Analyse three infrastructure cases', 'Link each solution to the drudgery or risk it removed'],
      body: `These cases tackle **daily drudgery and health risks** with **simple, low-cost** designs that ordinary people can use.`,
      example: {
        title: 'Three cases from the book',
        text: `**Hippo Water Roller (Pettie Petzer and Johan Jonker):** World Vision reports that people in parts of Africa and Asia walk about **6 km (3.7 miles)** for water, with women and children carrying about **19 litres** on their heads. **Solution:** a large round **barrel with a long handle** that holds up to **90 litres** and is **rolled** along the ground, with a **filter cap** to keep water clean. **Outcome:** less time and energy spent, fewer trips, lower infection risk from repeated collection at shared sources, and more time for earning a livelihood.

**Liter of Light (MyShelter Foundation):** Many communities lack clean energy, while heavy electricity use adds greenhouse gases. **Solution:** a **discarded plastic bottle filled with water and bleach**, fitted in the roof, spreads **sunlight** into the home. It has lit homes in countries including the Philippines, Bangladesh, Nepal, Pakistan, India, Brazil, Colombia, Peru, Kenya and Egypt, and reduced electricity use.

**SavvyLoo (Pennine Energy Innovation):** The book cites that **eight million toilets flush away 300 billion litres of water a year**, adding to raw sewage in rivers and strain on water treatment. **Solution:** a **waterless toilet** for rural communities and temporary settlements, that separates urine and dries faeces in **3–5 days** into dry bio-waste, which can be turned into bio-energy. **Outcome:** hygienic, low-cost, protects users from pathogens and odour, reduces infections and saves water.`,
      },
      tryIt: {
        title: 'Find the daily drudgery',
        prompt: 'List three tiring daily chores in a village or slum you know. For one, describe a Hippo-Roller-style idea: simple, cheap, made from common materials.',
      },
      card: [
        'Hippo Roller: roll 90 litres instead of carrying 19 on the head.',
        'Liter of Light: a water-and-bleach bottle brings sunlight indoors.',
        'SavvyLoo: waterless toilet → dry bio-waste → bio-energy.',
        'Simple, low-cost designs can transform daily life at scale.',
      ],
      quiz: [
        [
          'How much water can the Hippo Water Roller carry?',
          ['Up to 90 litres', '5 litres', '19 litres', '500 litres'],
          0,
          'The barrel holds up to 90 litres.',
        ],
        [
          'What does a Liter of Light bottle contain?',
          ['Water and bleach', 'Oil and kerosene', 'Sand', 'Batteries'],
          0,
          'Discarded plastic bottles with water and bleach harness sunlight.',
        ],
        [
          'What does SavvyLoo save?',
          ['Water — it is a waterless toilet', 'Electricity only', 'Fuel for vehicles', 'Paper'],
          0,
          'It is a waterless sanitation solution.',
        ],
      ],
    },
    {
      id: 'dt-l11-3',
      title: 'Designing out poverty: Grameen Bank and Tony\'s Chocolonely',
      summary: 'Micro-credit for women entrepreneurs, and fair, direct trade for cocoa farmers.',
      simple:
        'A bank found that poor village women could earn if they could borrow small amounts, learn skills and sell together. A chocolate company paid cocoa farmers fairly and trained them, so their children could go to school.',
      minutes: 10,
      learn: ['Explain the root-cause findings behind Grameen\'s model', 'Explain how Tony\'s Chocolonely redesigned its supply chain'],
      body: `Both cases found the **root cause of poverty** through empathy-driven research and redesigned **how money flows** to the poorest people.`,
      example: {
        title: 'Two cases from the book',
        text: `**Grameen Bank (Bangladesh):** Research showed rural poverty came from **no rural enterprise** and **no access to finance**, and that the huge potential of **rural women** was unused.
**Solution:** **micro-loans repayable in many small instalments**, **demand-driven skills training**, helping women **unite to start micro-enterprises**, and a **marketing platform** for their products.
**Outcome:** women gained skills and credit, ran group businesses, **repaid their loans** from earnings, escaped poverty, gained self-esteem — and a micro-entrepreneurial culture grew.

**Tony's Chocolonely (Dutch chocolate company):** Cocoa farmers in **Ghana and Ivory Coast** — the first link of the chocolate supply chain — were poor; big companies and traders kept prices very low, and **children were used as labourers**.
**Solution:** buy **directly from farmers** (no intermediaries), **pay higher prices**, give **advanced agricultural training**, help farmers form **cooperatives**, and build **long-term partnerships**.
**Outcome:** better and more cocoa, higher income, **children going to school**, freedom from debt and stronger farmer groups.`,
      },
      tryIt: {
        title: 'Follow the money',
        prompt: 'Pick a product you buy (tea, rice, a handmade item). Draw its supply chain from producer to you. Where does most of the money stay? Suggest one Tony\'s-style change that sends more to the producer.',
      },
      card: [
        'Grameen: root causes = no enterprise + no finance; women\'s potential unused.',
        'Micro-loans + skills + group enterprise + market = women escape poverty.',
        'Tony\'s: direct buying, fair prices, training, cooperatives, long-term partnership.',
        'Fair income helped end child labour and send children to school.',
      ],
      quiz: [
        [
          'According to Grameen Bank\'s research, what fuelled rural poverty?',
          ['No rural enterprise and no access to finance', 'Too many banks', 'Too much rain', 'Too many schools'],
          0,
          'The team identified lack of enterprise and finance.',
        ],
        [
          'How did Tony\'s Chocolonely increase farmers\' income?',
          ['Buying directly at higher prices and training farmers', 'Paying lower prices', 'Using more intermediaries', 'Moving farms to Europe'],
          0,
          'Direct purchase, higher prices, training and cooperatives.',
        ],
      ],
    },
    {
      id: 'dt-l11-4',
      title: 'Kangaroo Mother Care',
      summary: 'A gentle, low-cost method that saves premature babies where incubators are scarce.',
      simple:
        'When there are not enough machines to keep tiny babies warm, the mother holds the baby skin-to-skin on her chest. Her warmth and heartbeat help the baby, and breastfeeding becomes easier.',
      minutes: 8,
      learn: ['Describe Kangaroo Mother Care and its key features', 'Explain why it is a powerful human-centred, frugal design'],
      body: `**The problem (Tanzania):** UNICEF data cited in the book says over **200,000 children are born prematurely** in Tanzania every year and about **9,500 do not survive**. Poor regions lack modern equipment and enough experienced health workers to keep newborns warm and fed.

**The method:** **Kangaroo Mother Care (KMC)**, endorsed by the **World Health Organization**, is caring for a pre-term baby **carried skin-to-skin with the mother**. WHO lists its key features:
- **early, continuous and prolonged skin-to-skin contact** between mother and baby;
- **exclusive breastfeeding** (ideally);
- it starts in hospital and can **continue at home**;
- small babies can be **discharged early**;
- mothers at home need **support and follow-up**.

**Why it works (WHO and UNICEF, as cited):**
- It is gentle and avoids the stress of a busy ward.
- WHO notes KMC is **at least equivalent to incubator care** in safety and thermal protection, measured by mortality.
- Skin-to-skin contact **warms and calms** the baby, helps **regulate its heartbeat**, strengthens **bonding** and supports **breastfeeding**.
- UNICEF reports it **significantly raises survival rates**.

> KMC is Design Thinking at its most human: the solution was already there — a mother's body — and design made it a reliable, teachable method.`,
      card: [
        'KMC = skin-to-skin care of pre-term babies with the mother.',
        'Features: early, continuous contact; breastfeeding; continue at home; early discharge; follow-up.',
        'WHO: at least as safe as incubators by mortality; UNICEF: raises survival.',
        'A frugal, human-centred solution where technology is scarce.',
      ],
      quiz: [
        [
          'What is the core of Kangaroo Mother Care?',
          ['Skin-to-skin contact between mother and baby', 'A new incubator', 'Baby formula', 'A hospital app'],
          0,
          'KMC is carrying the infant skin-to-skin with the mother.',
        ],
        [
          'Which organisation endorses KMC?',
          ['The World Health Organization', 'The World Bank', 'NASA', 'FSSAI'],
          0,
          'It has been endorsed by the WHO.',
        ],
      ],
    },
  ],
  [
    ['Omada Health provides…', ['Virtual integrated care with personal coaching', 'Physical gyms', 'Medicines only', 'Hospital beds'], 0, 'Digital tools plus one-to-one coaching.', 'easy'],
    ['The IDEO mental-health resource was designed for…', ['Practitioners serving children and young people', 'Software engineers', 'Hospital administrators', 'Parents only'], 0, 'It empowered mental-health practitioners.', 'medium'],
    ['The Hippo Water Roller is moved by…', ['Rolling it along the ground with a handle', 'Carrying it on the head', 'A motor', 'A bicycle only'], 0, 'It is pulled by hand and rolls.', 'easy'],
    ['Liter of Light reduces…', ['Electricity use by harnessing sunlight', 'Water use', 'Food waste', 'Travel time'], 0, 'Solar light reduces electricity use.', 'easy'],
    ['SavvyLoo turns faeces into…', ['Dry bio-waste that can become bio-energy', 'Fertiliser pellets only', 'Drinking water', 'Plastic'], 0, 'Desiccated faeces become dry bio-waste.', 'medium'],
    ['Grameen Bank\'s micro-loans were repaid…', ['In many small instalments from business earnings', 'In one large payment', 'Never', 'By the government'], 0, 'Multiple instalments; women repaid from revenue.', 'medium'],
    ['Which countries\' cocoa farmers did Tony\'s Chocolonely work with?', ['Ghana and Ivory Coast', 'India and Nepal', 'Brazil and Peru', 'Kenya and Egypt'], 0, 'Ghana and Ivory Coast.', 'medium'],
    ['According to WHO, KMC compared with incubator care is…', ['At least equivalent in safety and thermal protection', 'Always worse', 'Only for full-term babies', 'Not recommended'], 0, 'As cited in the book.', 'hard'],
    ['What do Hippo Roller, Liter of Light and SavvyLoo have in common?', ['Simple, low-cost designs that remove daily hardship', 'They are luxury products', 'They need the internet', 'They are only for cities'], 0, 'Frugal, human-centred designs.', 'medium'],
    ['Which outcome of Tony\'s Chocolonely concerns children?', ['Children are being sent to school', 'Children work more on farms', 'Children run cooperatives', 'Children sell chocolate'], 0, 'Fair income helped send children to school.', 'easy'],
  ]
);
