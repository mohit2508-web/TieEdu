// Module 13 — Education 5.0 (book Unit 7, pp. 120-135).
import { idModule } from './helpers';

export const module13 = idModule(
  13,
  'Education 5.0',
  'Human-centred education: its features, how it differs from Education 4.0, what LXD contributes, community-based learning, and how designers and teachers work together.',
  [
    {
      id: 'ild-l13-1',
      title: 'What Education 5.0 is',
      summary: 'Personalised, technology-enabled, competency-focused and sustainable.',
      simple:
        'Education 5.0 means learning that fits each person, uses technology to help people rather than replace them, builds thinking, emotional and social skills, and is linked to a better, sustainable world.',
      minutes: 9,
      learn: [
        'Name the four features of Education 5.0',
        'List cognitive, emotive and social competencies',
      ],
      body: `The book describes **Education 5.0** by four features:

| Feature | Meaning |
|---|---|
| **Personalised learning** | Shaped by each learner's needs, problems, cognitive level and preferences |
| **Technology integrated with learning** | AI, machine learning, AR and VR combined with values, emotional intelligence and social sensitivity |
| **Psychosocial competencies** | Curriculum and pedagogy develop cognitive, emotive and social competencies |
| **Sustainability and ethics** | Education linked to the Sustainable Development Goals |

### Three groups of competencies

| Cognitive | Emotive | Social |
|---|---|---|
| Creative thinking | Empathy | Effective communication |
| Critical thinking | Managing your own emotions | Relationships across differences |
| Decision making | Understanding others' emotions | Sociability |
| Problem solving | Sensitivity to others' emotions | Reading social needs and problems |
| | Managing your own and others' vulnerability | Contributing to solving social problems |`,
      tryIt: {
        title: 'Three competencies',
        prompt:
          'Pick one cognitive, one emotive and one social competency your capstone session could build. Write one activity moment for each.',
      },
      card: [
        'Personalised, technology-integrated, competency-focused, sustainable.',
        'Competencies: cognitive, emotive, social.',
      ],
      quiz: [
        [
          'Linking education to the Sustainable Development Goals is which feature?',
          ['Sustainability and ethics', 'Personalised learning', 'Psychosocial competencies', 'Technology integration'],
          0,
          'The book links Education 5.0 to the SDGs under sustainability and ethics.',
        ],
        [
          'Empathy is listed as which type of competency?',
          ['Emotive', 'Cognitive', 'Social', 'Technical'],
          0,
          'Empathy is the first emotive competency.',
        ],
      ],
    },
    {
      id: 'ild-l13-2',
      title: 'Education 4.0 and 5.0 compared',
      summary: 'Focus, technology, the educator\'s role and the learning outcome.',
      simple:
        'The book sees Education 4.0 as mainly about technology skills, and Education 5.0 as about the whole person: technology becomes a helper, and teachers become coaches and mentors.',
      minutes: 9,
      learn: [
        'Compare the two on four parameters',
        'Describe the educator\'s role in Education 5.0',
      ],
      body: `| Parameter | Education 4.0 (as the book describes it) | Education 5.0 |
|---|---|---|
| **Principal focus** | Equip students with advanced technology (AI, ML, robotics, big data); less attention to differences between learners | Holistic development; personalised curricula built on each learner's competencies and preferences |
| **Role of technology** | The prime driving force | An enabling force for human potential: AI-supported personalised learning; VR and AR for experiential learning |
| **Role of the educator** | Content creators uploading to portals | Coaches and mentors who develop cognitive, emotional, social and ethical growth through inductive pedagogy |
| **Learning outcome** | Science, technology, engineering and maths skills | Cognitive, emotive and social competencies, plus values, ethics and scruples |

> **A note on the framing.** The book calls Education 4.0 "dehumanizing". That is the authors' strong view, made to sharpen the contrast. Technology skills still matter. The point of Education 5.0 is to keep them **in service of** human development, not to drop them.`,
      tryIt: {
        title: 'Coach, not uploader',
        prompt:
          'Write two things you will do in your capstone session as a coach or mentor that a content uploader would never do.',
      },
      card: [
        'Education 5.0: holistic, personalised, technology as an enabler.',
        'Educators become coaches and mentors.',
        'Outcome: competencies plus values and ethics.',
      ],
      quiz: [
        [
          'In Education 5.0, the book says educators should mainly act as…',
          ['Coaches and mentors', 'Content uploaders only', 'Examiners only', 'Technicians'],
          0,
          'Education 5.0 casts educators as coaches and mentors.',
        ],
        [
          'How does Education 5.0 see technology?',
          ['As an enabling force for human potential', 'As the only goal', 'As something to avoid', 'As irrelevant'],
          0,
          'Technology is deployed as an enabler.',
        ],
      ],
    },
    {
      id: 'ild-l13-3',
      title: 'How LXD serves Education 5.0, and community-based learning',
      summary: 'Nine LXD contributions and three community illustrations from the book.',
      simple:
        'Learner experience designers support Education 5.0 by making learning engaging, personal, collaborative, inductive, ethical and inclusive. One powerful way is community-based projects, where learners solve real local problems.',
      minutes: 11,
      learn: [
        'Name LXD\'s contributions to Education 5.0',
        'Describe three community-based learning examples',
      ],
      body: `### What LXD strategists contribute

Meaningful, engaging experiences (games, simulations, role plays) · integration of human competencies with technology skills (Design Thinking before building digital products) · personalised learning paths · collaborative learning · inductive pedagogy · experiential learning through technology and social interaction · ethics and sustainability linked to the SDGs · social and emotional competencies (Design Thinking, frugal engineering, forum theatre, Six Thinking Hats, fish-bowl exercises) · inclusive learning (culturally congruent content, mixed groups for belonging).

### Community-based developmental activities

**1. Experiential learning: poverty in a rural community.** Learners did empathy-driven research and found two causes: lack of skills and livelihood, and poor agricultural marketing infrastructure that forced farmers to sell cheaply to intermediaries. Their ideas: skill programmes in fruit, vegetable and cereal processing for youth and women; help them start enterprises; buy raw materials from local farmers. Reflection led to a concept of integrated economic development.

**2. Social and emotional competencies: a Social Exchange Programme.** Members of community-based organisations (CBOs) were more interested in sport than in a youth empowerment programme. Learners proposed an exchange: they trained CBO members to identify skill gaps and mobilise youth; CBO members taught them indigenous games and how to run tournaments. It worked, and learners learned situation analysis, collaboration and empathy.

**3. Cognitive and metacognitive competencies: a health campaign.** Learners researched health behaviours, built communication materials, ran a campaign, and six months later evaluated its accuracy, clarity, methods and their own ability to orchestrate it.`,
      tryIt: {
        title: 'A local problem',
        prompt:
          'Name one real problem near your learners that a short community project could address. Which competency would it build?',
      },
      card: [
        'LXD makes learning engaging, personal, collaborative, inductive, ethical and inclusive.',
        'Community projects build experiential, social, emotional and metacognitive competencies.',
      ],
      quiz: [
        [
          'In the Social Exchange Programme, what did CBO members teach the learners?',
          ['Indigenous games and how to run tournaments', 'Accounting', 'Coding', 'Nothing'],
          0,
          'It was a two-way exchange: games and tournament management in return.',
        ],
        [
          'Evaluating their own health campaign six months later mainly built learners\'…',
          ['Metacognitive competencies', 'Typing speed', 'Memorisation', 'Handwriting'],
          0,
          'The book links the evaluation level to metacognitive competency.',
        ],
        [
          'Which cause of rural poverty did learners identify?',
          ['Poor agricultural marketing infrastructure', 'Too many schools', 'High internet speed', 'Too much rain only'],
          0,
          'Lack of storage and marketing forced sales to intermediaries at low prices.',
        ],
      ],
    },
    {
      id: 'ild-l13-4',
      title: 'LXD strategists and teachers, working together',
      summary: 'Three areas of collaboration: personalised experiences, social-emotional competencies, inclusion.',
      simple:
        'Designers and teachers work as equals. Designers study learners and design the content and activities; teachers run them, guide learners and mentor them. Together they make learning personal, social and inclusive.',
      minutes: 9,
      learn: [
        'Describe the split of roles between designers and teachers',
        'Name three ways teachers deliver inclusive pedagogy',
      ],
      body: `The book stresses a **horizontal** relationship: no hierarchy between LXD strategists and teachers.

| Area | LXD strategists | Teachers | Outcome |
|---|---|---|---|
| **Personalised experiences** | Use Design Thinking to find each learner's needs, level, background and preferences; design culturally congruent content and inductive strategies | Orchestrate the inductive pedagogy; deploy content as guided instruction at each phase | Learning that meets needs and solves learning problems |
| **Social and emotional competencies** | Design community-based interventions linked to the SDGs | Guide learners to research problems with empathy, implement interventions, and make action plans with CBOs | Empathy, communication, socialisation, relationships, collaboration |
| **Inclusion, equity, belonging** | Appraise each learner's cognitive and demographic background; design for each | (1) Mentor individuals; (2) group by similar level and culture; (3) blend all pedagogies for mixed classes | Learners feel included, equal and that they belong |`,
      tryIt: {
        title: 'Split the work',
        prompt:
          'If you had a designer partner for your capstone, which three tasks would you give them and which three would you keep as the teacher?',
      },
      card: [
        'Designers research and design; teachers orchestrate and mentor.',
        'A horizontal partnership, not a hierarchy.',
        'Inclusion: mentor individuals, group similar learners, blend for mixed groups.',
      ],
      quiz: [
        [
          'Who orchestrates the inductive pedagogy in class, according to the book?',
          ['Teachers', 'LXD strategists only', 'Developers', 'Learners alone'],
          0,
          'Teachers orchestrate; strategists design.',
        ],
        [
          'Which is one of the teachers\' three ways of applying inclusive pedagogy?',
          ['Blending all pedagogies for a mixed classroom', 'Excluding some learners', 'Using one method for all always', 'Removing group work'],
          0,
          'They mentor individuals, group similar learners, or blend pedagogies for mixed groups.',
        ],
      ],
    },
  ],
  [
    ['Which is a feature of Education 5.0?', ['Personalised learning', 'One fixed curriculum for all', 'No technology', 'Only exams'], 0, 'Personalised learning is the first feature.', 'easy'],
    ['Critical thinking is a… competency.', ['Cognitive', 'Emotive', 'Social', 'Physical'], 0, 'It is cognitive.', 'easy'],
    ['In Education 5.0, technology is…', ['An enabling force', 'The only goal', 'Banned', 'Irrelevant'], 0, 'An enabler of human potential.', 'easy'],
    ['The relationship between LXD strategists and teachers is described as…', ['Horizontal, without hierarchy', 'Strictly top-down', 'Competitive', 'Unnecessary'], 0, 'A horizontal power equation.', 'easy'],
    ['Community-based developmental activities are linked to…', ['The UN Sustainable Development Goals', 'Stock markets', 'Sports leagues only', 'Exam boards'], 0, 'They are linked to the SDGs.', 'medium'],
    ['Learners trained CBO members to identify skill gaps. Which competencies did this build?', ['Social and emotional', 'Typing', 'Rote memory', 'Physical fitness'], 0, 'Situation analysis, collaboration, empathy.', 'medium'],
    ['Under Education 5.0, the learning outcome includes…', ['Values, ethics and scruples as well as competencies', 'Only STEM skills', 'Only grades', 'Only attendance'], 0, 'Holistic outcomes.', 'medium'],
    ['Designing culturally congruent content for each learner is done by…', ['LXD strategists', 'Developers', 'Only the learners', 'Examiners'], 0, 'Strategists appraise and design.', 'medium'],
    ['Why does this course add a note to the book\'s "dehumanizing" label for Education 4.0?', ['Technology skills still matter; 5.0 puts them in service of people', 'Education 4.0 never existed', 'The book is wrong about 5.0', 'Technology is useless'], 0, 'It is the authors\' strong framing; tech skills remain useful.', 'hard'],
    ['A mixed class has learners of very different levels and cultures. Which teacher strategy fits best?', ['Blend all pedagogies and use mixed groups for cross-cultural exchange', 'Teach only the strongest', 'Separate everyone permanently', 'Skip group work'], 0, 'Blended pedagogy fosters exchange and belonging.', 'hard'],
  ]
);
