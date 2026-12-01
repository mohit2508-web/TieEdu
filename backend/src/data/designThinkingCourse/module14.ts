// Module 14 — Design Thinking leverages enterprise learning (book Unit 14, pp. 110-126).
import { dtModule } from './helpers';

export const module14 = dtModule(
  14,
  'Design Thinking for Better Training',
  'Fourteen classroom stories show how facilitators empathise with learners and redesign how they teach — role plays, hand-holding, ARCS, peer teaching and more.',
  [
    {
      id: 'dt-l14-1',
      title: 'The learner is the user: empathise first',
      summary: 'Treat every learning problem like a design problem — the same pattern as any product.',
      simple:
        'A trainer is also a designer. The "user" is the learner. If learners are confused, bored or shy, the trainer first finds out why, then changes the way of teaching until it works for them.',
      minutes: 8,
      learn: ['Apply the Design Thinking pattern to training', 'Read a training case using the book\'s analytical framework'],
      body: `In this unit the book treats each **facilitator** as a Design Thinker and each **learner** as the end user. Every case uses the same **analytical framework**:

| Part | Question |
|---|---|
| **Principal character** | Who is the facilitator, in which sector? |
| **Objectives** | What should learners be able to do? |
| **Problem identified** | Through empathy or observation — what is getting in the way? |
| **Interventions** | What Design Thinking-driven changes did the facilitator make? |
| **Achieved output** | What changed in the classroom? |
| **Expected outcome** | What will learners do better in their working lives? |

This is the same empathise → define → ideate → test loop you learned for products — applied to people's learning.`,
      diagram: {
        title: 'Training as a design loop',
        mermaid: `flowchart LR
  O[Observe learners] --> P[Find the real barrier]
  P --> I[Redesign the teaching]
  I --> T[Try it in class]
  T --> A[Check assessments]
  A -. not working .-> O`,
      },
      card: [
        'Facilitator = Design Thinker; learner = end user.',
        'Framework: character, objectives, problem, interventions, output, outcome.',
        'Find the real learning barrier before changing the method.',
      ],
      quiz: [
        [
          'In this unit, who is the "end user"?',
          ['The learner', 'The training company', 'The examiner', 'The government'],
          0,
          'Learners are the users of the learning design.',
        ],
        [
          'What comes first in each training case?',
          ['Identifying the learners\' problem through empathy or observation', 'Writing the exam', 'Buying equipment', 'Choosing a venue'],
          0,
          'The problem is identified before interventions.',
        ],
      ],
    },
    {
      id: 'dt-l14-2',
      title: 'When learners cannot follow: language, steps and hand-holding',
      summary: 'Vernacular role plays, demonstrate-then-replicate, guided hand-holding, chunking and simple-to-complex.',
      simple:
        'If learners do not understand, change how you teach: use their own language, show first and let them copy, help them one step at a time, give small pieces, and start simple before going deep.',
      minutes: 12,
      learn: ['Match five learning barriers to the interventions that solved them', 'Use the six-step demonstrate-replicate method'],
      body: `### Cases from the book
**Mutual funds (BFSI facilitator):** Learners from non-finance backgrounds could not follow lectures and slides in English. **Intervention:** selling strategies shown through a **role play scripted in the local language**; some learners acted, others observed. Actors learned through **active experimentation and concrete experience**, observers through **reflective observation**. All understood the selling strategies and did well in assessment.

**Insurance selling (BFSI facilitator):** One learner could not grasp the lecture. **Six steps:**
1. Facilitator **demonstrates** the selling strategy.
2. Learner **replicates** it.
3. Facilitator gives **guided instructions and hand-holding** while the learner replicates.
4. Learner performs the **whole process**.
5. Learner **compares** their performance with the demonstration.
6. Learner **explores new strategies** and practises them.

**Hand embroidery (adult women):** One learner understood designs in theory but could not do them. **Intervention:** **guided instruction and hand-holding** — whenever she hit a problem, the facilitator helped her understand its cause and fix it. She gained confidence and her ethnic-design fabric was praised by assessors.

**Entrepreneurship (struggling learners):** **Elaborate** previous lessons, move from **simplest to most complex**, give an **overview before details**, have learners **summarise** after each session, and use **metaphors** and cognitive strategies.

**Life sciences:** Learners could not absorb large amounts at once. **Intervention:** **small chunks** with time to analyse each, and **visual, practical examples** for complex theory — protecting learners from **cognitive overload**.`,
      tryIt: {
        title: 'Teach one skill in six steps',
        prompt: 'Choose a small skill (sending a UPI payment, tying a tie). Write how you would teach it to an older person using the six demonstrate–replicate steps.',
      },
      card: [
        'Use the learners\' language — vernacular role plays.',
        'Demonstrate → replicate → hand-hold → full run → compare → explore.',
        'Hand-holding: help learners see the cause of each mistake and fix it.',
        'Small chunks, simple to complex, overview then detail, visual examples.',
      ],
      quiz: [
        [
          'In the mutual-funds case, why was the role play written in the local language?',
          ['Learners could not follow lectures in English', 'It was cheaper', 'The trainer did not know English', 'It was required by law'],
          0,
          'Language was the barrier.',
        ],
        [
          'What is step 5 of the demonstrate-replicate method?',
          ['The learner compares their performance with the demonstration', 'The learner takes an exam', 'The facilitator leaves the room', 'The learner teaches the class'],
          0,
          'Comparison with the demonstration.',
        ],
        [
          'Giving small chunks of content at a time protects learners from…',
          ['Cognitive overload', 'Boredom only', 'Too much practice', 'Peer pressure'],
          0,
          'Chunking prevents cognitive load.',
        ],
      ],
    },
    {
      id: 'dt-l14-3',
      title: 'When learners are bored or distracted: engagement designs',
      summary: 'Character role plays, problem-and-solution role plays, ARCS and metacognitive questioning.',
      simple:
        'If learners lose interest, give them a role to play, let one group act out a problem and another the solution, make the lesson feel relevant, and ask them "why do you think so?" to get them thinking.',
      minutes: 11,
      learn: ['Explain four engagement interventions', 'Describe the four parts of the ARCS model'],
      body: `**Tourism and hospitality:** Learners' attention span was falling. **Intervention:** present a **critical situation full of problems**, ask each learner to analyse it, then take a **character** (police officer, lawyer, social activist, strategic consultant…) and solve the problems **as that character**. Boredom vanished; analytical and creative ability showed in assessments.

**Retail management:** Some learners were confused and lost focus. **Intervention:** **Group A** acts out a problem in a retail store; **Group B** acts out the solution. Creativity, engagement, problem-solving and behavioural flexibility rose.

**Supply chain and logistics — the ARCS model:**
| Letter | Purpose |
|---|---|
| **A — Attention** | Draw learners' attention. |
| **R — Relevance** | Show why the programme matters to them. |
| **C — Confidence** | Build their belief they can succeed. |
| **S — Satisfaction** | Make them satisfied with the process and the outcome. |
Distracted learners re-engaged and completed the whole course.

**Entrepreneurship — metacognition:** Learners were passive listeners. **Intervention:** gentle questions inviting their views, then asking them to explain the **reason behind** each view. This built **metacognitive competency** — knowledge of **self, task and strategy** — and sharper analysis.`,
      tryIt: {
        title: 'Apply ARCS',
        prompt: 'You must teach a dull safety rule to new employees. Write one line for each of A, R, C and S describing what you would do.',
      },
      card: [
        'Character role play: solve a crisis "as" a professional.',
        'Problem/solution role play: Group A shows the problem, Group B the solution.',
        'ARCS: Attention, Relevance, Confidence, Satisfaction.',
        'Metacognition: knowledge of self, task and strategy — ask "why?".',
      ],
      quiz: [
        [
          'What does the "R" in ARCS stand for?',
          ['Relevance', 'Repetition', 'Review', 'Reward'],
          0,
          'Attention, Relevance, Confidence, Satisfaction.',
        ],
        [
          'Metacognitive knowledge includes knowledge of self, task and…',
          ['Strategy', 'Salary', 'Software', 'Schedule'],
          0,
          'Self-knowledge, task knowledge and strategy knowledge.',
        ],
        [
          'In the retail case, what did Group B do?',
          ['Acted out the solution to Group A\'s problem', 'Wrote a test', 'Watched silently', 'Left early'],
          0,
          'Group B presented the solution through role play.',
        ],
      ],
    },
    {
      id: 'dt-l14-4',
      title: 'Confidence, memory and peers',
      summary: 'Role models, rediscovering strengths, peer teaching and retention strategies.',
      simple:
        'Some learners hold back because they think they are not good enough. Show them someone like them who succeeded, remind them of their real talents, and let them teach each other — teaching others makes people remember the most.',
      minutes: 11,
      learn: ['Use behavioural modelling and strength-based coaching', 'Explain why teaching peers boosts retention'],
      body: `**Rural women and entrepreneurship:** They believed business was **only for the wealthy**, so they were unmotivated. **Intervention:** a **motivational success story** whose heroine was **like them** (behavioural modelling); the facilitator asked them to treat her as a **role model** and copy her **resource-driven** approach. The women became result-focused, motivated — and began using their own available resources (for example, starting a jam and pickle unit).

**A learner without a finance background:** He doubted he could be an entrepreneur. The facilitator asked about his past achievements — he was praised for **art and craft**. The facilitator showed that this reflects **creative competency**, the cornerstone of innovation. His self-esteem grew, he participated actively and built an impressive **Business Model Canvas**.

**A capable learner turned passive:** In a leadership boot camp, a competent learner had lost confidence after **unjustified criticism** and lack of recognition. The facilitator reminded him of his **past strong performances** and encouraged him to lead again.

**Peer-to-peer teaching (BFSI):** Learners with lower proficiency struggled with complex problems; **peer teaching** helped them gain problem-solving skill.

**Retention (retail):** After audio-visual materials, retention stayed around **50%**. Three interventions:
- **A — Document and narrate** what you learned to others → retention rose to **over 70%**.
- **B — Teach peers** → retention rose to **over 90%**.
- **C — Cognitive strategies:** association, repetition, visual imagery, mnemonics.`,
      tryIt: {
        title: 'Teach it back',
        prompt: 'After this lesson, explain the four interventions to a friend or family member in two minutes without looking. Then check what you missed — that is Intervention B in action.',
      },
      card: [
        'Behavioural modelling: a role model who looks like the learner.',
        'Strength-based coaching: link past successes to the new skill.',
        'Retention: documenting and narrating → 70%+; teaching peers → 90%+.',
        'Cognitive strategies: association, repetition, imagery, mnemonics.',
      ],
      quiz: [
        [
          'In the retail case, which intervention raised retention to over 90%?',
          ['Teaching peer learners', 'Watching more videos', 'Longer lectures', 'Written tests'],
          0,
          'Peer teaching gave the highest retention.',
        ],
        [
          'Why did the success story motivate the rural women?',
          ['Its heroine was similar to them and succeeded with her own resources', 'It was about a famous billionaire', 'It promised free money', 'It was very long'],
          0,
          'Demographic similarity made her a believable role model.',
        ],
        [
          'Which strength did the facilitator link to entrepreneurship for the learner without a finance background?',
          ['Creativity shown in his art and craft', 'His typing speed', 'His cricket skills', 'His handwriting'],
          0,
          'Creative competency is the cornerstone of innovation.',
        ],
      ],
    },
  ],
  [
    ['In the book\'s framework, the "achieved output" describes…', ['What changed in the classroom', 'The trainer\'s salary', 'The venue', 'The textbook'], 0, 'Output = change achieved.', 'easy'],
    ['Learners who observe a role play learn mainly through…', ['Reflective observation', 'Active experimentation', 'Memorisation', 'Punishment'], 0, 'Observers learn by reflective observation.', 'medium'],
    ['The six-step method starts with…', ['The facilitator demonstrating', 'The learner taking a test', 'A lecture with slides', 'Peer teaching'], 0, 'Demonstration comes first.', 'easy'],
    ['Hand-holding support means…', ['Guiding the learner through each problem and its cause', 'Doing the work for the learner', 'Ignoring mistakes', 'Giving marks freely'], 0, 'Guided instruction to understand and fix problems.', 'medium'],
    ['ARCS stands for…', ['Attention, Relevance, Confidence, Satisfaction', 'Analyse, Review, Create, Share', 'Aim, Repeat, Check, Score', 'Ask, Respond, Clarify, Summarise'], 0, 'ARCS model.', 'easy'],
    ['Taking on characters like a lawyer or police officer to solve a crisis is used to…', ['Engage learners and develop analytical and creative ability', 'Punish learners', 'Fill time', 'Test memory only'], 0, 'Character role play engaged learners.', 'medium'],
    ['Presenting content from simplest to most complex helps…', ['Struggling learners comprehend difficult material', 'Only advanced learners', 'Nobody', 'The examiner'], 0, 'Simple-to-complex sequencing.', 'easy'],
    ['Documenting and narrating learning raised retention to about…', ['Over 70%', 'Over 90%', 'Under 50%', '100%'], 0, 'Intervention A gave 70%+.', 'medium'],
    ['Behavioural modelling uses…', ['A role model similar to the learners', 'Strict rules', 'Fines', 'Long lectures'], 0, 'Learners copy a similar role model.', 'medium'],
    ['Asking learners to explain the reason behind their views builds…', ['Metacognitive competency', 'Physical stamina', 'Typing speed', 'Memory of dates'], 0, 'Knowledge of self, task and strategy.', 'hard'],
  ]
);
