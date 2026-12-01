// Module 13 — Design Thinking-driven innovation in corporate organisations (book Unit 13, pp. 105-109).
import { dtModule } from './helpers';

export const module13 = dtModule(
  13,
  'Design Thinking in Big Companies',
  'How Tata, Godrej, Hindustan Unilever, P&G and GE Healthcare used empathy and frugal engineering to build products for real lives.',
  [
    {
      id: 'dt-l13-1',
      title: 'Frugal products for rural India',
      summary: 'Tata Swach, Godrej Chotukool, Sunlight paste, Gillette Guard and the Tata Nano.',
      simple:
        'Big companies sent people to villages to see how families really live. Then they built cheap, simple products that fit those lives: a water purifier without electricity, a small battery fridge, a soot-removing paste, a safe razor and a low-cost car.',
      minutes: 12,
      learn: ['Analyse five corporate frugal innovations', 'Link each design choice to an observed user reality'],
      body: `In each case, notice **what the company observed** about users' lives and **which design choice** answered it. Frugal engineering means **keeping the core function** and **removing everything else**.`,
      example: {
        title: 'Five cases from the book',
        text: `**Tata Swach water purifier (Tata Group):** available in **non-electric** and electric forms; removes harmful bacteria and viruses; **no boiling**, no water wastage, no harmful chemicals; cheap and easy to maintain. The non-electric model suits **remote villages** without reliable power.

**Chotukool (Godrej & Boyce; idea of Gopalan Sunderraman):** a portable **45-litre** container that cools food to about **8–10 °C** on a **12-volt battery**, using **solid-state** cooling instead of a compressor. **Opens from the top** to keep cold air in. Cheap and low-energy for low-income rural homes with little electricity — and rural youth used it to open **small kiosks** selling cold drinks.

**Sunlight dish-washing paste (Hindustan Unilever):** in rural Asia and Africa, cooking on **wood, coal or kerosene** burns food inside pots and leaves **sticky black soot** outside. A **low-priced paste** made to remove grime, grease and soot.

**Gillette Guard (P&G):** researchers in rural India saw men **shaving without a mirror, soap, running water or electricity**. After **18 months** of development, a **low-cost razor** focused on safe, effective function launched for emerging markets. The book reports it came to represent **two of every three razors sold in India**.

**Tata Nano:** the world's cheapest car, for middle- and lower-income families. Frugal choices: high-quality **plastic panels joined with ultra-strong adhesive** (lighter yet stable), a **two-cylinder engine** reaching 100 km/h, seats with integrated backrests, **three lug nuts per wheel instead of four**, plus a reinforced front structure, 180 mm ground clearance and Euro IV compliance.`,
      },
      tryIt: {
        title: 'Frugal redesign',
        prompt: 'Pick one appliance at home. List its features, then cross out everything that is not core to its main job. What would a "Chotukool version" for a family with no regular electricity look like?',
      },
      card: [
        'Observe real lives first: no electricity, no running water, soot from wood fires.',
        'Keep the core function; remove the rest (Nano\'s three lug nuts, Gillette Guard).',
        'Low energy and low price open products to rural users.',
        'Frugal products can create livelihoods too (Chotukool kiosks).',
      ],
      quiz: [
        [
          'What did P&G researchers observe about rural shaving?',
          ['Men shaved without a mirror, soap, running water or electricity', 'Men preferred electric razors', 'Men did not shave', 'Barbers used imported blades'],
          0,
          'That insight shaped the Gillette Guard.',
        ],
        [
          'How does Chotukool keep cold air inside when opened?',
          ['It opens from the top', 'It has a fan', 'It uses ice blocks', 'It has two doors'],
          0,
          'Top-opening retains cool air.',
        ],
        [
          'Which Tata Nano feature shows "eliminate excess parts"?',
          ['Three lug nuts per wheel instead of four', 'Auto transmission', 'Euro IV compliance', 'Reinforced front'],
          0,
          'Eliminating excess parts is the essence of frugal engineering.',
        ],
      ],
    },
    {
      id: 'dt-l13-2',
      title: 'Empathy in health technology: GE Healthcare',
      summary: 'A children\'s MRI that feels like an adventure, and an affordable baby warmer.',
      simple:
        'Children were scared inside cold, dark MRI rooms, so GE decorated them as pirate ships and beaches — kids had fun and parents were happier. GE also made a low-cost baby warmer so poor clinics could keep newborns warm.',
      minutes: 9,
      learn: ['Explain how empathy changed the MRI experience', 'List the features that made the baby warmer suitable for poor clinics'],
      body: `GE Healthcare's cases show that empathy improves **both the experience and the access** of health technology.`,
      example: {
        title: 'Two cases from the book',
        text: `**Children-friendly MRI:** Staff saw that many children **got frightened and cried** during long MRI scans in **cold, dark rooms with flickering lights**. GE designed MRI rooms themed as **pirate ships, beaches and sandcastles**. Scans became fun, and the **patient satisfaction score rose**.

**Lullaby baby warmer:** Many community maternity centres in poor areas could not afford expensive baby warmers, contributing to high infant mortality. The Lullaby warmer was made **affordable**, with features the book lists: about **20% lower power consumption**, low wattage and failure rate, **69% faster warm-up**, uniform heat across the baby's body, smooth bed tilting for resuscitation, and a lifetime warranty on its Calrod heater (a tubular heating element). It is expected to help **reduce infant mortality** in under-served communities.`,
      },
      tryIt: {
        title: 'Redesign a scary experience',
        prompt: 'Think of a medical or official experience that frightens people (a blood test for a child, a court visit for an elderly person). Describe three design changes that would make it calmer, without changing the core procedure.',
      },
      card: [
        'Empathy can redesign the experience around a procedure, not just the device.',
        'Children\'s MRI: themes turned fear into fun; satisfaction rose.',
        'Affordable baby warmer: lower cost, lower power, faster warm-up.',
        'Access matters: a great device helps no one if clinics cannot afford it.',
      ],
      quiz: [
        [
          'What was the main problem GE observed in children\'s MRI scans?',
          ['Children were frightened in cold, dark rooms', 'The machine was too slow', 'Parents could not pay', 'Doctors were absent'],
          0,
          'Fear during long scans in unwelcoming rooms.',
        ],
        [
          'Why was the Lullaby baby warmer designed?',
          ['Community maternity centres could not afford expensive warmers', 'To replace incubators in big hospitals', 'To sell abroad only', 'To warm adults'],
          0,
          'Affordability for under-served maternity centres.',
        ],
      ],
    },
  ],
  [
    ['Tata Swach\'s non-electric model is ideal for…', ['Remote villages without reliable power', 'Luxury hotels', 'Factories', 'Ships'], 0, 'It needs no electricity.', 'easy'],
    ['Chotukool runs on…', ['A 12-volt battery with solid-state cooling', 'A compressor and mains power', 'Ice', 'Solar panels only'], 0, '12 V, solid-state.', 'medium'],
    ['Sunlight paste was designed to remove…', ['Soot, grease and grime from pots used on wood or coal fires', 'Rust from cars', 'Paint from walls', 'Ink stains'], 0, 'Soot from traditional cooking fuels.', 'easy'],
    ['How long did P&G take to develop Gillette Guard?', ['18 months', '18 days', '5 years', '1 week'], 0, '18 months.', 'medium'],
    ['The Tata Nano used plastic panels joined with…', ['Ultra-high-strength adhesives', 'Rivets only', 'Rope', 'Welding only'], 0, 'Adhesives reduced weight.', 'hard'],
    ['GE\'s children-friendly MRI was themed as…', ['Pirate ships and beaches', 'Classrooms', 'Hospitals', 'Office rooms'], 0, 'Pirate ships, sea beaches, sandcastles.', 'easy'],
    ['What improved after the children-friendly MRI?', ['Patient satisfaction score', 'Machine price', 'Scan cost', 'Staff numbers'], 0, 'Satisfaction rose.', 'easy'],
    ['The Lullaby warmer warms up about how much faster?', ['69%', '5%', '200%', '1%'], 0, '69% faster warm-up.', 'hard'],
    ['What do all these corporate cases share?', ['Observing users\' real conditions before designing', 'Highest possible price', 'Only urban customers', 'No testing'], 0, 'Empathy with real conditions.', 'medium'],
    ['Which product created livelihoods through small kiosks?', ['Chotukool', 'Gillette Guard', 'Tata Nano', 'Sunlight paste'], 0, 'Rural youth opened kiosks selling cold drinks.', 'medium'],
  ]
);
