// Module 10 — Design Thinking and frugal engineering in social development (book Unit 10, pp. 67-83).
import { dtModule } from './helpers';

export const module10 = dtModule(
  10,
  'Design Thinking for Social Good',
  'Why Design Thinking fits development work, and twelve frugal innovations from India that changed livelihoods, health and housing.',
  [
    {
      id: 'dt-l10-1',
      title: 'Why Design Thinking works for social problems',
      summary: 'Human-centred, collaborative, and built to scale with evidence.',
      simple:
        'Social problems are big and tangled. Design Thinking helps because it starts with the people affected, brings many helpers together, and grows solutions slowly while checking they really work.',
      minutes: 8,
      learn: ['Explain three reasons Design Thinking suits development work', 'Describe participatory monitoring and Result-Based Management'],
      body: `Design Thinking is a strong **catalyst for people-oriented development**.

### 1. Human-centred
It puts **human needs and problems at the centre**. By empathising with people affected by social problems, designers immerse themselves in their needs, hidden hopes and hard challenges. Immersion plus analysis leads to solutions that tackle the **root causes** and improve well-being — and to **sustainable**, people-centric development.

### 2. Collaborative and co-creative
Social problems are complex and need a **multidisciplinary** approach. Design Thinking brings together **local innovators, technical experts, community members, community-based organisations (CBOs), local administration and the affected people**. Involving the affected people **empowers communities** and makes solutions **inclusive, relevant, valid and sustainable**.

### 3. Scalable and impactful
The aim is not only quick relief. Solutions are tested and improved **iteratively**, the most **cost-effective** ideas are found, and they are **scaled up gradually** — in quality and quantity — for **long-term impact**.
- **Participatory monitoring and evaluation** keeps solutions **evidence-based and outcome-oriented**.
- Implementation rests on a **Result-Based Management System (RBMS)** for lasting transformation.`,
      card: [
        'Human-centred: root causes and well-being of affected people.',
        'Collaborative: experts, CBOs, administration and the community co-create.',
        'Scalable: test, find the cost-effective idea, scale gradually.',
        'Evidence from participatory monitoring; delivery through RBMS.',
      ],
      quiz: [
        [
          'Why do social problems need a multidisciplinary approach?',
          ['They are complex and multifaceted', 'They are always simple', 'They concern only engineers', 'They need no community input'],
          0,
          'Complex, multifaceted problems need diverse expertise.',
        ],
        [
          'Involving affected people in design mainly…',
          ['Empowers communities and makes solutions inclusive and sustainable', 'Slows everything down', 'Raises costs only', 'Is not recommended'],
          0,
          'Participation empowers and ensures inclusive, sustainable solutions.',
        ],
      ],
    },
    {
      id: 'dt-l10-2',
      title: 'Livelihood innovations',
      summary: 'An agricultural cart, a stone-removing harvester, artisans, handloom weavers and Bastar forest produce.',
      simple:
        'People listened closely to farmers, craftspeople, weavers and forest workers, then built simple tools and systems that saved effort and helped them earn more.',
      minutes: 12,
      learn: ['Analyse five livelihood cases with the problem → empathy → solution → impact pattern'],
      body: `Each case follows the same Design Thinking pattern: **problem → empathy-driven research → solution → outcome → expected social impact**. As you read, notice how empathy changed what was built.`,
      example: {
        title: 'Five cases from the book',
        text: `**1. Agricultural cart (KG Agrotech, Kamalesh):** Small farmers struggled to plough, sow and water — labour was costly and labourers had moved to towns. **Solution:** an **affordable multi-function cart** that ploughs, sows and waters. **Outcome:** less drudgery, less time, more energy for other income work.

**2. Multi-harvester (Dipak Reddy, Telangana):** Removing stones from farmland or barren land was back-breaking and expensive. **Solution:** a tractor-attached machine whose blade lifts stones from the surface and below, conveys and separates them, and drops the soil back (preventing erosion); it also helps harvest potatoes, carrots and beetroot. **Impact:** lower costs, and stony barren land can become cultivable.

**3. Rural artisans (Sumitra Das, West Bengal):** Craftspeople used traditional methods without demand-driven design or consistent quality, so they could not compete. **Solution:** a **co-creation model** — close monitoring from concept to finish, need-based improvements for durability and market demand, and training in designing demand-driven items. **Outcome:** better products, better income, an entrepreneurial culture.

**4. Handloom weavers (Ashima Banerjee — name changed in the book):** Hand-weaving could not match power looms on speed or design. **Solution:** a textile designer helped weavers add innovative designs; a **farmer producer organisation** of marginal **flower growers** supplied **natural colours**; **digital marketing** sold the sarees. **Outcome:** rising demand at home and abroad, steady income for weavers and flower farmers.

**5. Forest produce (Bastar se Bazar Tak, Satyendra Lilhare, Chhattisgarh):** Unemployed and underemployed youth and women collected **perishable** forest produce and sold it on unorganised platforms, staying poor. **Solution:** build their capacity to turn raw produce into **pure, long-lasting, value-added products** using indigenous processing. **Outcome:** proper income through an organised marketing network of **28 dealers**, protection of forest resources, and a growing entrepreneurial culture.`,
      },
      tryIt: {
        title: 'Spot the pattern',
        prompt: 'Choose one case. Write its problem, one empathy insight, the solution and the social impact — one line each. Then name one similar problem in your district.',
      },
      card: [
        'Pattern: problem → empathy → solution → outcome → social impact.',
        'Cart and multi-harvester: cut farm drudgery and cost.',
        'Artisans and weavers: design + market linkage = better income.',
        'Bastar: value addition turns perishable produce into income.',
      ],
      quiz: [
        [
          'What did the multi-harvester do besides removing stones?',
          ['Helped harvest root crops like potatoes and carrots', 'Sprayed pesticide', 'Sold produce online', 'Built houses'],
          0,
          'It also contributes to harvesting potatoes, carrots and beetroot.',
        ],
        [
          'Where did the handloom initiative get natural colours?',
          ['From a farmer producer organisation of flower growers', 'From imported chemicals', 'From paint shops', 'From the government'],
          0,
          'Marginal flower cultivators supplied natural colours.',
        ],
        [
          'What was the core problem of Bastar\'s forest produce collectors?',
          ['Their produce was perishable and sold on unorganised platforms', 'They had too many buyers', 'They lived in cities', 'They had no forests'],
          0,
          'Perishability and unorganised selling kept them poor.',
        ],
      ],
    },
    {
      id: 'dt-l10-3',
      title: 'Health, hygiene and housing',
      summary: 'Indigenous nutrition, pipe homes, auto-rickshaw homes, a clay refrigerator and breaking menstrual taboos.',
      simple:
        'Designers found low-cost answers using local foods, used pipes and clay, small vehicles and good education — so poor families could eat better, live safer and stay healthy.',
      minutes: 12,
      learn: ['Analyse five cases about health, hygiene and shelter', 'Explain why changing habits can be easier than changing systems'],
      body: `In several cases the team found it was **hard to change a whole system quickly** — but possible to change **habits** or provide a **low-cost alternative** that people could adopt right away.`,
      example: {
        title: 'Five cases from the book',
        text: `**1. Malnutrition among rural women in Karnataka (Krushi Mitra Grameen Abhiruddhe Sansthe):** Women had very low haemoglobin. Men worked uncertain road-construction jobs, so money and food were short — and in male-dominated homes, women often ate last and least. **Insight:** changing the system would be slow, but a **habit of cheap, nutritious indigenous food** could be built. Example: **broken wheat + jaggery + tamarind** (protein and fibre, iron, and vitamin C to absorb iron), plus locally available protein sources. **Outcome:** women adopted the habit and haemoglobin improved.

**2. Pipe homes (Sanai Constructions, Perala Manasa Reddy, 23-year-old civil engineer):** Pavement dwellers and migrants lived in unplanned shelters — too hot, flooded in monsoons, poor ventilation and sanitation. **Solution:** low-cost, durable **circular homes made from sewage pipes**, with living room, kitchen and bathroom.

**3. Auto-rickshaw home (Arun Prabhu, architect, Tamil Nadu):** For the homeless, construction and migrant workers and disaster victims — a **light, solar-powered, bolt-together home on an auto-rickshaw** with bedroom-cum-living space, kitchen, bath, toilet, terrace and windows, which can be moved.

**4. Clay refrigerator (Mansukh Bhai Prajapati):** People without electricity need to keep food cool. Using an **ancient technique**, he built a **clay fridge that works without electricity**, keeps food for **2–3 days**, is cheap and eco-friendly — and avoids the hydrofluorocarbons in electric fridges.

**5. Breaking menstrual taboos (Aditi Gupta):** Many people believed women are "impure" during periods, and many women lacked hygiene knowledge, leading to infections. **Solution:** a multimodal campaign — **workshops, printed and digital books, and a Menstrual Educator course**. **Outcome:** attitudes and behaviour changing, and more support from men.`,
      },
      tryIt: {
        title: 'Habit or system?',
        prompt: 'Think of one health problem in your community. Write one system-level change it needs and one small habit-level change that could start next week. Which would you design first, and why?',
      },
      card: [
        'Sometimes building a habit is faster than changing a system.',
        'Local inputs (food, clay, pipes) keep solutions affordable.',
        'Housing cases: pipe homes and auto-rickshaw homes for the homeless.',
        'Education campaigns change attitudes and behaviour, not just knowledge.',
      ],
      quiz: [
        [
          'Why does the broken wheat + jaggery + tamarind mix help haemoglobin?',
          ['Jaggery gives iron and tamarind\'s vitamin C helps absorb it', 'It is very sweet', 'It replaces water', 'It contains no iron'],
          0,
          'Iron from jaggery and vitamin C from tamarind together.',
        ],
        [
          'What is special about Mansukh Bhai Prajapati\'s refrigerator?',
          ['It is made of clay and works without electricity', 'It runs on petrol', 'It is very expensive', 'It uses more refrigerant gas'],
          0,
          'A clay fridge that needs no electricity.',
        ],
        [
          'Which tools did the menstrual-health campaign use?',
          ['Workshops, books and an educator course', 'Only television ads', 'Free sanitary pads only', 'Fines for taboos'],
          0,
          'Workshops, printed/digital books and a Menstrual Educator course.',
        ],
      ],
    },
    {
      id: 'dt-l10-4',
      title: 'Healthier food alternatives',
      summary: 'Oat milk for lactose-intolerant people, and a prebiotic ice cream that does not spike blood sugar.',
      simple:
        'Two young founders studied what made common foods hard on people\'s health, then made a plant-based milk and a sugar-free style ice cream that more people can enjoy.',
      minutes: 9,
      learn: ['Analyse two food-innovation cases', 'Separate the problem research from the product claim'],
      body: `These cases show Design Thinking applied to **food**: identify a real health problem with common products, then design an alternative that keeps the **taste people love**.

When you study product cases like these, keep two things apart: the **problem research** (what founders found) and the **product claims** (what the product promises). Health products must always be **tested and approved** before sale, and people with medical conditions should follow their doctor's advice.`,
      example: {
        title: 'Two cases from the book',
        text: `**Oat milk (Beta Dairy, founder Raunak — food technology graduate of NIFTEM):** The book cites that a large share of Indians are **lactose intolerant**, and raises concerns about hormones and antibiotics used in some dairy farming and the global risk of **antibiotic resistance**. **Solution:** a plant-based **oat milk** with taste and nutrition close to dairy milk, free of hormones and antibiotics, containing antioxidants and **beta-glucan** for gut health — suitable for lactose-intolerant people.

**Prebiotic ice cream (Anangamohan Food & Beverage, Santanu Adhikari):** A prototype ice cream **without MSG, synthetic colours or flavours**, sweetened with **lactulose** instead of glucose. Lactulose tastes sweet but is not absorbed in the stomach and small intestine, so it does not raise blood sugar the way glucose does, and it feeds **good gut bacteria** (Lactobacillus, Bifidobacterium) while reducing harmful ones.`,
      },
      tryIt: {
        title: 'Design a healthier swap',
        prompt: 'Pick a popular snack. Use the empathy map from Module 4 for someone who loves it but must eat healthier. Suggest one swap that keeps the taste they love.',
      },
      card: [
        'Find the health problem in a familiar product, keep the taste people love.',
        'Oat milk: a dairy alternative for lactose-intolerant people.',
        'Prebiotic ice cream: lactulose sweetness without a blood-sugar spike.',
        'Health products need testing and approval; follow medical advice.',
      ],
      quiz: [
        [
          'Who is oat milk especially suitable for, according to the case?',
          ['People with lactose intolerance', 'Only athletes', 'Only babies', 'People allergic to oats'],
          0,
          'Lactose-intolerant people can consume oat milk comfortably.',
        ],
        [
          'What sweetens the prebiotic ice cream?',
          ['Lactulose', 'Glucose', 'Refined sugar', 'MSG'],
          0,
          'Lactulose is sweet but not absorbed like glucose.',
        ],
      ],
    },
  ],
  [
    ['Design Thinking suits social development mainly because it is…', ['Human-centred, collaborative and scalable', 'Fast and expensive', 'Focused on profit only', 'Done without communities'], 0, 'The book gives those three reasons.', 'easy'],
    ['RBMS stands for…', ['Result-Based Management System', 'Rural Business Marketing Scheme', 'Rapid Build Manufacturing System', 'Regional Budget Monitoring Service'], 0, 'Result-Based Management System.', 'medium'],
    ['The agricultural cart helped farmers by…', ['Ploughing, sowing and watering in one affordable tool', 'Selling crops online', 'Removing stones', 'Building homes'], 0, 'A multifunctional, affordable cart.', 'easy'],
    ['Pipe homes were designed by…', ['Perala Manasa Reddy', 'Arun Prabhu', 'Aditi Gupta', 'Dipak Reddy'], 0, 'A 23-year-old civil engineer.', 'medium'],
    ['The auto-rickshaw home is notable for being…', ['Portable, solar-powered and easy to dismantle', 'Made of gold', 'Very large', 'Permanent and fixed'], 0, 'Light, bolt-together and movable.', 'easy'],
    ['How long can the clay refrigerator preserve food?', ['2–3 days', '2–3 months', '2–3 hours', 'One year'], 0, 'The book says 2–3 days.', 'medium'],
    ['In the Karnataka case, why focus on food habits instead of the family system?', ['Changing the system is slow; habits could change sooner', 'The system was perfect', 'Women asked for medicines', 'Food was free'], 0, 'The team realised habit change was quicker.', 'hard'],
    ['Bastar se Bazar Tak built a marketing network of how many dealers?', ['28', '5', '100', '2'], 0, 'An organised platform of 28 dealers.', 'hard'],
    ['Which case used digital marketing and natural flower colours?', ['Handloom weavers in West Bengal', 'Multi-harvester', 'Clay fridge', 'Oat milk'], 0, 'Ashima Banerjee\'s handloom initiative.', 'medium'],
    ['The menstrual-health campaign aimed for…', ['Attitude and behaviour change', 'Selling a product only', 'Banning festivals', 'Building clinics only'], 0, 'Sensitisation leading to attitudinal and behavioural change.', 'easy'],
  ]
);
