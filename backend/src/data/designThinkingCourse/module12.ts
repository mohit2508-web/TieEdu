// Module 12 — Cases from a Design Thinking consultancy ("Design for Good") (book Unit 12, pp. 96-104).
import { dtModule } from './helpers';

export const module12 = dtModule(
  12,
  'Inside a Design Thinking Consultancy',
  'Six assignments of a consultancy the book calls "Design for Good": a factory workforce, two health products, a nervous learner, a water container and a training manual.',
  [
    {
      id: 'dt-l12-1',
      title: 'Fixing a factory by listening to the workers who left',
      summary: 'Labour turnover and absenteeism at a food-processing factory in West Godavari.',
      simple:
        'A factory kept losing workers. The designers asked the people who had quit why they left: heavy carrying, no breaks, no chance to talk with each other. Fixing those human problems brought productivity back.',
      minutes: 10,
      learn: ['Trace a workplace problem to its human root causes', 'Name four interventions and their effects'],
      body: `**Situation:** A food-processing factory in **West Godavari, Andhra Pradesh** had **high labour turnover** and **high absenteeism**. Production fell and the company lost market share.

**Empathy:** The consultancy used **human-centred problem analysis**. Designers had empathetic conversations with **casual workers who had left** and encouraged them to explain why. Three causes emerged:
- **Drudgery:** besides running machines, workers carried heavy raw materials and finished goods between units, like porters.
- **No chance to socialise:** fearing a union, management told supervisors to stop workers socialising, and loaded them with work so they had no time.
- **No rest:** apart from lunch, there were no breaks — causing physical fatigue and mental monotony, which drove absenteeism.

**Interventions:**
| Intervention | What it did |
|---|---|
| **Workforce participation** | Replace suspicion with an empathetic culture. Supervisors were trained as **quality management facilitators** and formed **mixed quality circles** to find win-win solutions. Workers felt engaged and empowered; morale rose. |
| **Cross-functional mirroring** | Each department analysed another department's problems and suggested fixes, building empathy and collaboration. |
| **A cafeteria** | Coffee breaks before and after lunch, a place to relax and socialise, and free health drinks. |
| **Trolleys** | Trolleys to move materials, ending the porter work. |

**Results:** stronger peer relationships and solidarity (less attrition), a collaborative culture between management and workers, less fatigue and monotony, less drudgery — and **higher productivity**.`,
      tryIt: {
        title: 'Exit interview, Design Thinking style',
        prompt: 'Write five open, non-judgemental questions you would ask a worker who has just left a job, to find the human root causes. Avoid questions that blame the worker.',
      },
      card: [
        'Ask the people who left — they reveal the real causes.',
        'Causes: drudgery, no socialising, no rest.',
        'Fixes: quality circles, cross-functional mirroring, cafeteria and breaks, trolleys.',
        'Human-centred changes raised morale and productivity.',
      ],
      quiz: [
        [
          'Whom did the designers interview to find the causes of turnover?',
          ['Workers who had left the job', 'Only the owners', 'Customers', 'Competitors'],
          0,
          'They had empathetic discussions with casual labourers who had left.',
        ],
        [
          'What is "cross-functional mirroring"?',
          ['Each department analyses another department\'s problems and suggests fixes', 'Installing mirrors in the factory', 'Copying a competitor', 'Rotating managers'],
          0,
          'One department perceives and analyses the problems of another.',
        ],
        [
          'Which intervention removed the porter-like drudgery?',
          ['Introducing trolleys', 'The cafeteria', 'Quality circles', 'Health drinks'],
          0,
          'Trolleys carried raw materials and finished goods.',
        ],
      ],
    },
    {
      id: 'dt-l12-2',
      title: 'When a product helps some users but harms others',
      summary: 'A tomato concentrate re-engineered into lycopene powder, and a heart drug re-designed after talking to families.',
      simple:
        'Two products worked for most people but caused problems for some. By talking closely to those people, the designers found the hidden reason and suggested a changed product that worked for everyone.',
      minutes: 9,
      learn: ['Explain how empathy uncovered an overlooked user group', 'Describe the re-engineering in each case'],
      body: `In both cases the product was **mostly effective**, but a **group of users was being failed**. Empathy-driven research found **why**.

*These are business cases from the book. Any change to food supplements or medicines must be made by qualified experts and approved by regulators, and people should follow their doctor's advice.*`,
      example: {
        title: 'Two cases from the book',
        text: `**Tomato concentrate → lycopene powder (an entrepreneur in Jharkhand):** She sold a tomato concentrate rich in the antioxidant **lycopene**, positioned as a nutritional supplement. But tomato is **acidic**, and some regular users — especially people with **uric acid or kidney problems** — had health complaints, and some had **gastric irritation**.
**Intervention:** designers worked with food-processing specialists, who developed a process to **extract lycopene** from tomatoes. She began selling **lycopene powder** instead of concentrate — the antioxidant **without the acidity**. **Outcome:** people with kidney and gastric trouble could also use it.

**A heart drug (a pharmaceutical company):** A new brand containing only **atorvastatin** (which lowers LDL and triglycerides) was positioned to reduce ischaemic heart attacks. Yet some users still had heart problems.
**Intervention:** designers talked empathetically with these users **and their families**, and learned that in their cases the problem was **blood clotting**, not cholesterol build-up. The company introduced a **combination drug** with atorvastatin and **clopidogrel** (an anti-clotting component). **Outcome:** later research found ischaemic heart disease among users fell considerably.`,
      },
      card: [
        'Look for the users a product is failing — they hold the key insight.',
        'Lycopene powder kept the benefit and removed the acidity.',
        'Talking to families revealed clotting, not cholesterol, as the cause.',
        'Health product changes need experts, approval and medical advice.',
      ],
      quiz: [
        [
          'Why did some users react badly to the tomato concentrate?',
          ['Tomato is acidic, affecting people with uric acid, kidney or gastric problems', 'It was too sweet', 'It had no lycopene', 'It was too expensive'],
          0,
          'The acidity caused problems for some users.',
        ],
        [
          'What did talking to patients\' families reveal in the heart-drug case?',
          ['Their heart problems were caused by blood clotting', 'They never took the drug', 'They wanted a cheaper drug', 'The drug tasted bad'],
          0,
          'Clotting, not LDL build-up, was the cause.',
        ],
      ],
    },
    {
      id: 'dt-l12-3',
      title: 'Designing for people\'s feelings and habits',
      summary: 'A nervous learner, waist-carried water pots in West Bengal, and a manual for fishermen.',
      simple:
        'A shy student gained confidence when his group praised every effort. Village women got water pots shaped to carry on the waist, as they always had. A trainer lived with fishermen before writing their manual — and they approved it.',
      minutes: 11,
      learn: ['Explain positive reinforcement as a design intervention', 'Show how culture shaped a product', 'Describe end-user validation of a training manual'],
      body: `These three cases show that **feelings, habits and culture** are design inputs, just like cost and technology.`,
      example: {
        title: 'Three cases from the book',
        text: `**A learner who would not join group work:** In a management training class, one student refused to join group discussions. The facilitator spoke with him privately and **probed gently**: years earlier, his college team had harshly criticised him for not having clever ideas, leaving him with an inferiority complex.
**Intervention:** the facilitator formed a group briefed to **encourage and appreciate every effort**. The group welcomed his ideas, praised him, and even chose him as **spokesperson**. When he got nervous presenting, the facilitator kept encouraging every valid point — **positive reinforcement**. **Outcome:** his self-confidence and self-esteem were restored.

**Water pots in North 24 Parganas, West Bengal:** Groundwater had **arsenic**. A donor-funded welfare organisation gave villagers pure water in **flat-bottomed rectangular plastic containers**, designed to be carried on the head as in North India. But women in this area traditionally carry water **on the waist**; the containers slipped, and carrying by the handle hurt their arms. Men were away working.
**Intervention:** after empathetic talks and **participatory planning** with the women, designers suggested **local potters make sealed, curved earthenware pots** that sit on the waist, with a small pipe to fill them and a seal of hay and sun-baked mud. **Outcome:** women carried pure water comfortably, and potters gained income.

**A manual for fishermen:** A development organisation needed a **vernacular manual** on modern fish harvesting and processing. An instructional designer **lived with the fishermen**, treated their problems as his own, and defined a clear problem statement. With the organisation's strategists he developed and implemented action plans that **raised the fishermen's income**, then asked the fishermen if they could adopt them. Most approved; some suggested changes, which were added. Only then were the **end-user-validated** plans written into the manual.`,
      },
      tryIt: {
        title: 'Spot the culture',
        prompt: 'Think of a product or form designed in one region and used in another (a container, a government form, a mobile app). Name one cultural habit it ignores and suggest a design change.',
      },
      mistakes: [
        { mistake: 'Assuming a design that works in one region will work everywhere.', fix: 'Observe local habits — in West Bengal water is carried on the waist, not the head.' },
      ],
      card: [
        'Positive reinforcement can rebuild a learner\'s confidence.',
        'Culture decides acceptance: waist-carried, curved, sealed earthenware pots.',
        'Local potters as suppliers created income too.',
        'Validate training content with end users before publishing it.',
      ],
      quiz: [
        [
          'What technique did the facilitator use to restore the student\'s confidence?',
          ['Positive reinforcement', 'Punishment', 'Ignoring him', 'Giving him extra tests'],
          0,
          'Appreciating every effort is positive reinforcement.',
        ],
        [
          'Why did the plastic water containers fail in the West Bengal villages?',
          ['Women there carry water on the waist, and the flat containers slipped', 'They leaked arsenic', 'They were too small', 'They were too expensive'],
          0,
          'The design ignored the local habit of carrying on the waist.',
        ],
        [
          'What did the instructional designer do before writing the fishermen\'s manual?',
          ['Lived with the fishermen and validated the action plans with them', 'Copied an existing manual', 'Asked only officials', 'Wrote it in English only'],
          0,
          'He immersed himself and incorporated end-user validated plans.',
        ],
      ],
    },
  ],
  [
    ['What two problems hurt the West Godavari factory?', ['Labour turnover and absenteeism', 'High prices and low demand', 'Floods and drought', 'Theft and fraud'], 0, 'Turnover and absenteeism.', 'easy'],
    ['Supervisors in the factory case were trained as…', ['Quality management facilitators', 'Security guards', 'Sales agents', 'Accountants'], 0, 'They formed and coordinated quality circles.', 'medium'],
    ['Why did management originally restrict socialising?', ['Fear of an organised labour union', 'To save electricity', 'Because workers asked for it', 'For hygiene'], 0, 'They feared union formation.', 'medium'],
    ['The lycopene powder was better for some users because it…', ['Kept the antioxidant without tomato\'s acidity', 'Was cheaper', 'Contained more acid', 'Tasted sweeter'], 0, 'Acidity was removed.', 'medium'],
    ['The combination heart drug added…', ['An anti-clotting component', 'More sugar', 'Vitamins only', 'Nothing new'], 0, 'Clopidogrel, an anti-clotting component.', 'hard'],
    ['How did the facilitator discover the student\'s past criticism?', ['By empathetic probing in a private conversation', 'From his marksheet', 'From other students', 'He guessed'], 0, 'Private interaction and probing.', 'easy'],
    ['Who made the new water vessels in the West Bengal case?', ['Local potters', 'A plastic factory', 'The government', 'Foreign suppliers'], 0, 'Local potters gained work.', 'easy'],
    ['The water vessels were sealed with…', ['Hay and sun-baked mud', 'Plastic caps', 'Wax', 'Cloth'], 0, 'Hay and sun-baked mud.', 'hard'],
    ['What made the fishermen\'s manual trustworthy?', ['It contained action plans validated by the fishermen themselves', 'It was very long', 'It was printed in colour', 'It was written quickly'], 0, 'End-user validation.', 'medium'],
    ['What do all six consultancy cases have in common?', ['Empathy with the affected people revealed the real cause', 'They all reduced prices', 'They all used technology', 'They all involved factories'], 0, 'Empathy-driven research led to the solution.', 'medium'],
  ]
);
