// Module 9 — Researching your learners (book Unit 3 tools and cases, pp. 75-82).
import { idModule } from './helpers';

export const module9 = idModule(
  9,
  'Researching Your Learners',
  'Empathy maps, personas, turning a persona into a programme, and diagnosing gaps by observation.',
  [
    {
      id: 'ild-l9-1',
      title: 'The empathy map: says, thinks, does, feels',
      summary: 'Four boxes that capture a learner from the inside, worked on the book\'s music student.',
      simple:
        'An empathy map has four boxes: what the learner says, what they think, what they do, and how they feel. Filling it in helps you design for the real person, not an imagined one.',
      minutes: 10,
      learn: [
        'Fill in an empathy map for a learner',
        'Tell "says" apart from "thinks"',
        'Use an empathy map to find a design idea',
      ],
      body: `An **empathy map** is a qualitative research tool with four quadrants:

| Says | Thinks |
|---|---|
| What the learner tells you, in their words | What they believe, hope or worry about, often unspoken |
| **Does** | **Feels** |
| How they actually behave | Their emotions about learning and their goals |

### Says vs thinks

What people **say** and what they **think** can differ. A learner may say "I am fine with the lectures" while thinking "I will never use this". Interviews give you *says*; careful listening and follow-up questions get at *thinks*.

### From map to design

Look for **tension between boxes**. If someone *feels* excited about creating but *does* only passive tasks in class, your design should give them a chance to create.`,
      example: {
        title: 'John, a student of Music & Drama',
        text: 'Says: he prefers activity-based learning; learns best through practical work; his institution\'s practical classes don\'t let him experiment with tune and rhythm. Thinks: he will soon create innovative background music, perhaps for action films, and should protect it by copyright. Does: on weekends he experiments with his synthesiser, combining new tunes with new rhythms. Feels: jovial when he imagines that success.',
      },
      tryIt: {
        title: 'Map one learner',
        prompt:
          'Talk to one of your capstone learners for ten minutes. Fill the four boxes. Then write one design idea that comes from a tension between two boxes.',
      },
      mistakes: [
        { mistake: 'Filling the map from your own assumptions.', fix: 'Fill it from what a real learner said and did; mark guesses as guesses.' },
      ],
      card: [
        'Four boxes: says, thinks, does, feels.',
        'Says and thinks can differ; listen for both.',
        'Design ideas come from tensions between boxes.',
      ],
      quiz: [
        [
          'John experiments with his synthesiser every weekend. Which quadrant?',
          ['Does', 'Says', 'Thinks', 'Feels'],
          0,
          'Observable behaviour goes in "does".',
        ],
        [
          'John believes he should protect his future music with copyright. Which quadrant?',
          ['Thinks', 'Says', 'Does', 'Feels'],
          0,
          'Beliefs and plans in his mind go in "thinks".',
        ],
        [
          'Where do the best design ideas from an empathy map usually come from?',
          ['Tensions between what a learner says, thinks, does and feels', 'The longest box', 'The teacher\'s preferences', 'The course price'],
          0,
          'A gap between boxes shows an unmet need.',
        ],
      ],
    },
    {
      id: 'ild-l9-2',
      title: 'Building a persona: the Madhuja Pareekh case',
      summary: 'A realistic profile of one typical learner, field by field.',
      simple:
        'A persona is a short, realistic profile of one typical learner: background, goals, how they like to learn, needs, problems and personality. It keeps the whole team designing for a real person.',
      minutes: 10,
      learn: [
        'List the fields of a learner persona',
        'Build a persona from real interviews',
      ],
      body: `The book's persona template has these fields:

- Name of the learner
- Academic or technical background
- Learning objective
- Cognitive proficiency level
- Learning style *(see the Evidence note in Module 3: use it as a preference, not a fixed type)*
- Unsatisfied needs or desires
- Problems
- Behavioural features
- Area of interest, present occupation, aspired occupation, and the link between learning and livelihood
- Preferred mode: classroom, live online, online self-paced, or blended

### The book's persona

| Field | Madhuja Pareekh |
|---|---|
| Background | Certification course in bakery and confectionery |
| Learning objective | Admission to a diploma programme in bakery and confectionery |
| Cognitive level | Application-oriented: follows recipes and bakes with precision |
| Preference | Learns through activities |
| Unsatisfied desire | A small bakery restaurant on the ground floor of her home |
| Problem | Not enough capital to set it up |
| Behaviour | Polite, avoids arguments, likes making friends |
| Occupation now and aspired | Intern in a hotel bakery; wants her own bakery as an entrepreneur |
| Learning-livelihood link | The diploma's entrepreneurship topic will prepare her for her venture |
| Preferred mode | Blended: self-paced online for theory, lab-based for practicals |`,
      tryIt: {
        title: 'Your capstone persona',
        prompt:
          'Build one persona for your capstone learners using the fields above. Base it on at least one real conversation.',
      },
      card: [
        'A persona is one realistic, typical learner.',
        'Include goals, level, needs, problems, behaviour and preferred mode.',
        'Build it from real interviews, not guesses.',
      ],
      quiz: [
        [
          'What is Madhuja\'s main problem in the persona?',
          ['Not enough capital to set up her bakery restaurant', 'She cannot bake', 'She dislikes people', 'She has no internet'],
          0,
          'Her problem is inadequate financial resources.',
        ],
        [
          'Which mode does Madhuja prefer?',
          ['Blended: self-paced online theory and lab-based practicals', 'Classroom only', 'Live online only', 'No training'],
          0,
          'She wants a blend of self-paced online and lab-based learning.',
        ],
        [
          'Why should a persona be built from real conversations?',
          ['So the team designs for a real learner, not an imagined one', 'It is faster to guess', 'Personas are only for marketing', 'It is required by WCAG'],
          0,
          'Real data keeps the design honest.',
        ],
      ],
    },
    {
      id: 'ild-l9-3',
      title: 'From persona to programme',
      summary: 'How the book turns Madhuja\'s persona into a learning programme.',
      simple:
        'Once you know the learner, each part of the programme follows: the title, the main topics, how it is delivered and how it is taught all come from her goals and problems.',
      minutes: 9,
      learn: [
        'Derive a programme title and components from a persona',
        'Choose mode and method from the persona',
      ],
      body: `The book designs a programme for Madhuja straight from her persona:

| Factor | Decision | Why (from the persona) |
|---|---|---|
| **Title** | Entrepreneurship Development & Enterprise Management | She wants to launch her own bakery and confectionery business |
| **Core components** | Design Thinking, Agile-based production, business model, strategic planning, marketing | Design Thinking for customer-centric products; a business model covering value proposition, key resources, customers, relations, digital marketing and promotion; plans for action, problem solving and risk |
| **Mode** | Self-paced online for theory + lab-based practicals | Learn theory in her own time; get advice and handholding from instructors on hard tasks like risk management |
| **Method** | Problem-centred, solution-seeking activities, not content-heavy | She learns through activities |

### The habit to build

Every design decision should be traceable to something in the persona. If you cannot say which field a decision comes from, question it.`,
      tryIt: {
        title: 'Trace your decisions',
        prompt:
          'Write four decisions for your capstone (title, components, mode, method). Next to each, write the persona field it comes from.',
      },
      card: [
        'Title, components, mode and method all come from the persona.',
        'Every decision should trace back to a persona field.',
      ],
      quiz: [
        [
          'Why does the book choose a problem-centred method for Madhuja?',
          ['Her persona shows she learns through activities', 'It is the cheapest method', 'She asked for lectures', 'It needs no instructor'],
          0,
          'The method follows her stated preference for learning through activities.',
        ],
        [
          'Why does her programme include a business model?',
          ['To clarify value proposition, resources, customers and marketing for her bakery', 'Because every course must have one', 'To replace practicals', 'For an exam only'],
          0,
          'The business model gives a clear picture of her restaurant business.',
        ],
      ],
    },
    {
      id: 'ild-l9-4',
      title: 'Finding gaps by observation: the junior trainers case',
      summary: 'Diagnose where each learner is stuck on the Bloom ladder, then design for each group.',
      simple:
        'Watch and ask learners a few questions, one for each level from remembering to creating. Where the answers turn from "yes" to "no" is their gap. Then group learners by gap and give each group the right activity.',
      minutes: 11,
      learn: [
        'Write one diagnostic question per cognitive level',
        'Group learners by the level where they are stuck',
        'Design an intervention for each group',
      ],
      body: `The book's LX designer interviews and observes **junior trainers** (interns at a learning consultancy) about **role play** as a training method. One question per level:

| Question | If "no", the gap is in… |
|---|---|
| Are they aware of role play as a medium of facilitation? | Retention |
| Can they explain its process and benefits? | Understanding |
| Can they run a role play for any group? | Application |
| Can they compare role play with structured simulation? | Analysis |
| Can they evaluate how well role play fosters experiential and collaborative learning? | Evaluation |
| Can they script an innovative role play? | Creation |

### The groups and interventions

| Group | Gap | Intervention |
|---|---|---|
| Ramesh, Tara, Ananya | Retention | An audio-visual orientation; they document the inputs and explain role play to others |
| Jeevan, Manas, Madhushree | Understanding | Observe a series of role plays, then answer questions on their themes |
| David, Seema, Muskan | Application | Active participation in role plays |
| Arman, Asif, Akshay | Analysis | Compare two role plays with similar themes; list how role play differs from simulation |
| Anish, Bela, John, Madan | Evaluation | Evaluate the significance of each character in a role play |
| Pratim, Robin, Rahul | Creation | Design new role plays through brainstorming and mind mapping |

You will meet these levels properly in Module 11 (Bloom's revised taxonomy).`,
      tryIt: {
        title: 'Six questions',
        prompt:
          'Write six yes/no diagnostic questions about one skill in your capstone, one per level from retention to creation.',
      },
      card: [
        'One diagnostic question per level: retention to creation.',
        'The first "no" shows where the learner is stuck.',
        'Group by gap; give each group a fitting intervention.',
      ],
      quiz: [
        [
          'Trainers can run a role play but cannot compare it with a simulation. Where is their gap?',
          ['Analysis', 'Retention', 'Creation', 'Understanding'],
          0,
          'Comparative analysis is the analysis level.',
        ],
        [
          'The book\'s intervention for the creation gap is…',
          ['Designing new role plays through brainstorming and mind mapping', 'An audio-visual orientation', 'Watching role plays only', 'A multiple-choice test'],
          0,
          'Creation is built through brainstorming and mind mapping.',
        ],
        [
          'What does the first "no" in the sequence of diagnostic questions tell you?',
          ['The level at which the learner is stuck', 'The learner\'s age', 'The best price for the course', 'Nothing useful'],
          0,
          'It locates the gap on the cognitive ladder.',
        ],
      ],
    },
  ],
  [
    ['An empathy map has four quadrants: says, thinks, does and…', ['Feels', 'Buys', 'Writes', 'Scores'], 0, 'Says, thinks, does, feels.', 'easy'],
    ['A persona describes…', ['One realistic, typical learner', 'The course price', 'The final exam', 'The teacher'], 0, 'A persona is a profile of a typical learner.', 'easy'],
    ['Madhuja\'s aspired occupation is…', ['Running her own bakery as an entrepreneur', 'Bank clerk', 'Music producer', 'Software engineer'], 0, 'She wants to float her own bakery.', 'easy'],
    ['If trainers are not even aware of role play as a facilitation medium, the gap is in…', ['Retention', 'Creation', 'Evaluation', 'Analysis'], 0, 'Not remembering is a retention gap.', 'easy'],
    ['"I am fine with the lectures" spoken aloud goes in which quadrant?', ['Says', 'Thinks', 'Does', 'Feels'], 0, 'Spoken words go in "says".', 'medium'],
    ['Madhuja\'s programme title follows from which persona field?', ['Her aspired occupation and unsatisfied desire', 'Her favourite colour', 'Her age', 'Her exam rank'], 0, 'Her goal of launching a bakery drives the title.', 'medium'],
    ['The group asked to evaluate each character in a role play has a gap in…', ['Evaluation', 'Retention', 'Application', 'Understanding'], 0, 'Evaluating significance is the evaluation level.', 'medium'],
    ['A designer fills an empathy map from their own assumptions. What is the risk?', ['Designing for an imagined learner, not a real one', 'The map becomes too long', 'It breaks WCAG', 'Nothing'], 0, 'Maps must come from real learners.', 'medium'],
    ['A learner feels excited about creating but only does passive tasks in class. What does this tension suggest?', ['Give them chances to create', 'Give more lectures', 'Remove practicals', 'Ignore it'], 0, 'Design to resolve the tension.', 'hard'],
    ['Why group the junior trainers by gap instead of giving everyone the same session?', ['Each group needs a different intervention for its level', 'Groups are cheaper', 'The book forbids whole-class teaching', 'To shorten the course'], 0, 'Interventions match the diagnosed level.', 'hard'],
  ]
);
