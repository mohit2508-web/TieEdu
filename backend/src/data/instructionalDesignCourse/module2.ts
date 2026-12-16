// Module 2 — Theories I: order and structure (book Unit 1 A, D, E; pp. 3-12).
import { idModule } from './helpers';

export const module2 = idModule(
  2,
  'Theories I: Order and Structure',
  'How to sequence content so it sticks: Reigeluth, Ausubel, advance organisers and cognitive load.',
  [
    {
      id: 'ild-l2-1',
      title: 'Reigeluth\'s Elaboration Theory: the big picture first',
      summary: 'Start general, then go specific; recap, summarise and sequence on purpose.',
      simple:
        'Show learners the whole map before the streets. Give the big idea first, then the details, remind them of the last lesson, and ask them to sum up what they learned.',
      minutes: 10,
      learn: [
        'Apply "generalisation, then specification" to a lesson',
        'Choose between linear and spiral sequencing',
        'Use metaphor, analogy and summarising to help memory',
      ],
      body: `### The zoom lens

**Charles Reigeluth's Elaboration Theory** says instruction should work like a camera zoom: start with a **wide, simple view** of the whole subject, then zoom in to the details, then zoom back out to see how the details fit.

The book turns this into seven strategies:

| Strategy | What you do |
|---|---|
| **Generalisation, then specification** | Give a holistic overview first, then the detailed parts |
| **Elaborate the previous lesson** | Start each session by clarifying what came before |
| **Learners summarise** | After each session, learners write their own summary |
| **Linear sequencing** | Arrange topics from the simplest to the most complex |
| **Spiral sequencing** | Teach the simple version of every topic first, then return to each at a higher level |
| **Metaphor and analogy** | Link the unknown to something already known |
| **Cognitive strategies** | Use association, repetition, visual imagery and mnemonics |

### Linear or spiral?

- **Linear** works when each topic truly depends on the one before (you cannot do long division before subtraction).
- **Spiral** works when learners need the **whole picture early**, for example a management course where every tool touches every other.`,
      diagram: {
        title: 'Linear and spiral sequencing',
        mermaid: `flowchart LR
  subgraph Linear
  A1[Topic A] --> B1[Topic B] --> C1[Topic C]
  end
  subgraph Spiral
  A2[A basic] --> B2[B basic] --> C2[C basic] --> A3[A advanced] --> B3[B advanced] --> C3[C advanced]
  end`,
      },
      example: {
        title: 'Enterprise Management',
        text: 'The designer first gives a holistic idea of Enterprise Management as a broad subject. Only then come the specific tools: SWOT, PESTLE, VRIO and the Hoshin Kanri planning system. Before teaching Value Chain Analysis, learners are reminded of the primary line functions and secondary support functions of an enterprise.',
      },
      tryIt: {
        title: 'Map, then streets',
        prompt:
          'For a topic you teach, write a two-sentence overview a complete beginner could follow. Then list the three to five detailed parts you would teach after it, in order.',
      },
      card: [
        'Start with a simple overview, then go into detail.',
        'Recap the previous lesson before starting a new one.',
        'Ask learners to summarise in their own words.',
        'Linear: simple to complex. Spiral: all topics simply, then all again deeper.',
      ],
      quiz: [
        [
          'In spiral sequencing, learners first…',
          ['Learn the simplest version of all topics, then return to each at a higher level', 'Master one topic completely before seeing the next', 'Learn only the hardest topics', 'Skip the basics'],
          0,
          'Spiral sequencing covers every topic simply first, then revisits each in more depth.',
        ],
        [
          'Before teaching Value Chain Analysis, the book\'s designer first recaps…',
          ['The primary and secondary functions of an enterprise', 'The final exam pattern', 'Marketing slogans', 'The company\'s share price'],
          0,
          'Elaborating the previous lesson links new content to what learners already have.',
        ],
        [
          'Which strategy links an unknown idea to a known one?',
          ['Metaphor and analogy', 'Linear sequencing', 'Spiral sequencing', 'Summarisation'],
          0,
          'Metaphor and analogy build a bridge of similarity from the known to the unknown.',
        ],
        [
          'When is linear sequencing the better choice?',
          ['When each topic depends on the one before', 'When learners need the whole picture early', 'When there is no content', 'Always, in every subject'],
          0,
          'Linear order suits content where each step builds directly on the previous one.',
        ],
      ],
    },
    {
      id: 'ild-l2-2',
      title: 'Ausubel\'s Subsumption Theory: hook new to known',
      summary: 'Prior knowledge decides what can be learned; four ways to attach new ideas.',
      simple:
        'People learn new things by hooking them onto things they already know. Your job is to find those hooks and attach the new idea firmly, so it is understood, not just memorised.',
      minutes: 10,
      learn: [
        'Explain "meaningful learning" versus rote learning',
        'Name and tell apart the four kinds of subsumption',
        'Plan a lesson that starts from what learners know',
      ],
      body: `### What learners already know decides what they can learn

The psychologist **David Ausubel** argued that the most important single factor in learning is **what the learner already knows**. New information must be connected (*subsumed*) into the knowledge already in the learner's mind. Learning that hooks on this way is **meaningful learning**, the opposite of "parrot-like" memorisation.

The book lists five principles:
1. Introduce the most general ideas first, then analyse them.
2. Include new information **and** what was learned before.
3. Compare and cross-reference new and old concepts.
4. Bridge the gap between what learners know and what they need to learn.
5. Fit new inputs into the learner's existing memory structure instead of building a separate one.

### Four ways to attach new ideas

| Kind | What happens | Strategic Planning example |
|---|---|---|
| **Derivative** | A new example of an idea learners already hold | They know Strategic Planning; now meet SWOT, PESTLE, SOAR, Logical Framework |
| **Correlative** | Adds detail that extends the idea | Add data analysis so they can do data-driven planning |
| **Superordinate** | A bigger idea that sits above what they know | Strategic architecture of the value chain, brand architecture |
| **Combinatorial** | Joins ideas from different fields | SWOT used both for an enterprise and for life coaching |`,
      example: {
        title: 'SWOT for companies and for people',
        text: 'Crossing from enterprise strategy into life coaching, the designer shows SWOT working for both: Strengths of enterprises and individuals, Weaknesses of both, Opportunities in the situation for both, and Threats to both. That is combinatorial subsumption.',
      },
      tryIt: {
        title: 'Find the hook',
        prompt:
          'Choose a new idea you must teach. Write: (1) one thing your learners already know that it can hang on, (2) which of the four kinds of subsumption you will use, (3) the one sentence that makes the link.',
      },
      mistakes: [
        { mistake: 'Starting a new topic as if learners know nothing.', fix: 'Begin by activating what they already know and build from it.' },
        { mistake: 'Building the new idea in isolation.', fix: 'Compare and cross-reference it with earlier concepts so it joins existing memory.' },
      ],
      card: [
        'Prior knowledge is the biggest factor in learning.',
        'Meaningful learning connects new ideas to known ones.',
        'Four kinds: derivative, correlative, superordinate, combinatorial.',
        'Always plan the hook before the new content.',
      ],
      quiz: [
        [
          'Adding data analysis to what learners know about Strategic Planning is…',
          ['Correlative subsumption', 'Derivative subsumption', 'Superordinate subsumption', 'Rote learning'],
          0,
          'Correlative subsumption adds intensive detail that extends the existing idea.',
        ],
        [
          'Using SWOT for both enterprises and individuals is…',
          ['Combinatorial subsumption', 'Linear sequencing', 'Derivative subsumption', 'Spiral sequencing'],
          0,
          'Combinatorial subsumption synthesises ideas from different domains.',
        ],
        [
          'Meaningful learning is the opposite of…',
          ['Parrot-like memorisation', 'Learning with examples', 'Learning from experience', 'Group work'],
          0,
          'The book contrasts meaningful learning with parrot-like rote memorisation.',
        ],
        [
          'For Ausubel, the most important factor in learning is…',
          ['What the learner already knows', 'The length of the lesson', 'The colour of the slides', 'The size of the class'],
          0,
          'Prior knowledge decides what new information can be connected.',
        ],
      ],
    },
    {
      id: 'ild-l2-3',
      title: 'Advance organisers: give the mind a shelf',
      summary: 'Expository, narrative, graphic and skimming organisers, and the KWL chart.',
      simple:
        'Before the details, give learners a frame to put them on: a short overview, a story, a diagram or a quick preview of what is coming. Then the new facts have a place to land.',
      minutes: 9,
      learn: [
        'Name four kinds of advance organiser',
        'Build a KWL chart for a unit',
        'Choose an organiser that suits your topic',
      ],
      body: `### A shelf before the books

**Advance organisers** are short introductions, given **before** new content, that help learners combine new information with what they already know. They are Ausubel's main practical tool.

The book's example topic is **Enterprise Management**:

| Organiser | What the designer does |
|---|---|
| **Expository** | Gives a general overview of Enterprise Management with its primary line and secondary functions |
| **Narrative** | Tells a story of how cross-functional collaboration helped an enterprise succeed in a project |
| **Graphic** | Shows an empty Balanced Scorecard (Learning & Development → Business Process → Customer Relations → Financial Growth) and asks learners to fill it from the bottom up |
| **Skimming** | Shows the names of next unit's planning tools on moving slides, so learners preview what is coming |

### The KWL chart

Before a unit ends, learners fill three columns:

- **K, Know:** what I already know about this topic
- **W, Want:** what I want to learn
- **L, Learned:** what I actually learned

The **K** column activates prior knowledge, **W** gives a purpose, and **L** makes learners notice their own progress.`,
      diagram: {
        title: 'The graphic organiser from the book',
        mermaid: `flowchart BT
  L[Learning and Development] --> B[Business Process Management]
  B --> C[Customer Relations]
  C --> F[Financial Growth]`,
      },
      tryIt: {
        title: 'Your KWL chart',
        prompt:
          'Draw three columns, K, W and L. Fill K and W now for the topic of this course ("instructional design"). Come back and fill L when you finish Module 7.',
      },
      card: [
        'An advance organiser comes before new content and frames it.',
        'Four kinds: expository, narrative, graphic, skimming.',
        'KWL: what I Know, what I Want to learn, what I Learned.',
        'Pick the organiser that suits the topic and the learners.',
      ],
      quiz: [
        [
          'Showing the names of next unit\'s tools on moving slides is which organiser?',
          ['Skimming organiser', 'Narrative organiser', 'Graphic organiser', 'Expository organiser'],
          0,
          'A skimming organiser previews the parts still to come.',
        ],
        [
          'In a KWL chart, the "W" column records…',
          ['What the learner wants to learn', 'What the teacher wrote', 'Weekly marks', 'Weak areas of the class'],
          0,
          'W is what the learner wants to learn, giving the unit a purpose.',
        ],
        [
          'A story of how cross-functional teamwork made a project succeed is a…',
          ['Narrative organiser', 'Skimming organiser', 'Graphic organiser', 'Rubric'],
          0,
          'A narrative organiser uses a story to frame the new content.',
        ],
      ],
    },
    {
      id: 'ild-l2-4',
      title: 'Sweller\'s Cognitive Load Theory: don\'t overload the mind',
      summary: 'Working memory is small; cut the extras, chunk the content, use more than one channel.',
      simple:
        'Our short-term memory can only hold a little at a time. If you pour in too much at once, most of it spills out. Keep it short, cut the extras and give it in small pieces.',
      minutes: 10,
      learn: [
        'Explain working memory and cognitive overload',
        'Apply brevity, varied techniques and bite-sized chunks',
        'Spot extraneous material in a lesson',
      ],
      body: `### A small cup

**John Sweller's Cognitive Load Theory** says learners can take in and keep information only if it does **not overload their working memory**, the short-term memory that holds what we are thinking about right now. Working memory can hold only a little at a time. What it processes well moves into long-term memory. When too much arrives at once, that is **cognitive load**, and most of it slips away and never reaches long-term memory.

### Three basic strategies from the book

**1. Brevity and conciseness.** Remove everything that is not needed. If a video is planned, cut redundant content, extra graphics and decorative images from the first draft.

**2. Use different instructional techniques.** Give information in different forms: text, audio, flowcharts, bar diagrams, images, video. Different channels and processing methods share the load.

**3. Make learning bite-sized.** Divide content into smaller units and present them one by one, in a logical order. Nothing overloads working memory, and the content moves forward into long-term memory.

> **Evidence note.** "Use different techniques" does not mean showing the same words as text and as narration at the same time. Research (and Mayer's redundancy principle, Module 5) shows that **duplicate** channels add load. Use a picture with spoken words, not a slide of text read aloud.`,
      example: {
        title: 'Trimming a video',
        text: 'When an audio-visual show is planned, the book\'s designer "will try to reduce the redundancy of content, extraneous graphics, and superfluous images from the first cut of the audio-visual film". Every second that does not teach is removed.',
      },
      tryIt: {
        title: 'Cut one slide',
        prompt:
          'Open a slide or handout you use. Remove everything that does not help the learner do the task: decorative images, repeated sentences, side stories. How much shorter is it?',
      },
      mistakes: [
        { mistake: 'Putting a full paragraph on a slide and reading it aloud.', fix: 'Show a picture or key words and speak the explanation.' },
        { mistake: 'Teaching a whole complex model in one go.', fix: 'Split it into bite-sized units presented in a logical order.' },
      ],
      card: [
        'Working memory is small; overload means forgetting.',
        'Cut what is not needed.',
        'Use different forms, but do not duplicate the same words.',
        'Teach in small, ordered chunks.',
      ],
      quiz: [
        [
          'According to Cognitive Load Theory, what happens when too much information arrives at once?',
          ['Much of it slips away before reaching long-term memory', 'Learners remember more', 'Long-term memory fills up', 'Nothing changes'],
          0,
          'Overloaded working memory cannot pass the information on to long-term memory.',
        ],
        [
          'Removing decorative images from a training video applies which strategy?',
          ['Brevity and conciseness', 'Spiral sequencing', 'Narrative organiser', 'Superordinate subsumption'],
          0,
          'Brevity means cutting everything that does not help learning.',
        ],
        [
          'Which use of "different techniques" can increase load?',
          ['Showing a full text slide while reading the same text aloud', 'A diagram with spoken explanation', 'A short video followed by a quiz', 'A chart in a handout'],
          0,
          'Duplicating the same words in two channels is redundant and adds load.',
        ],
        [
          'Dividing content into small units presented one by one is called…',
          ['Making learning bite-sized', 'Combinatorial subsumption', 'Skimming', 'Elaboration'],
          0,
          'Bite-sized learning keeps each piece within working memory.',
        ],
      ],
    },
    {
      id: 'ild-l2-5',
      title: 'Six more ways to lighten the load',
      summary: 'Goal setting, known examples, problem completion, split attention, imagination, isolate then integrate.',
      simple:
        'You can make hard learning feel lighter: let learners pick goals, use examples they know, give one solved problem then a slightly harder one, keep all sources together, ask them to imagine the outcome, and teach complex models one part at a time.',
      minutes: 11,
      learn: [
        'Use the problem completion effect to build skill',
        'Prevent split attention in a lesson',
        'Teach a complex model by isolation, then integration',
      ],
      body: `The book adds six more strategies to prevent cognitive load:

**1. Need-based goal setting.** If the institution forces fixed goals, learners focus only on those. Let learners set goals from their own learning needs and pick the order of topics; self-directed learning reduces stress and load.

**2. Application of known examples.** Pair an unfamiliar theory with an example learners already know well.

**3. Problem completion effect.** Give a problem matched to the learner's level. When they solve it, appreciate them, then give a **similar problem that is slightly harder**. Each success makes the next step easier because they can link the new problem to the one they just solved.

**4. Preventing split attention.** Load rises when learners must combine information from two or more separate sources at once. Integrate them: video, slides and text presented in sync so they say the same thing in one place.

**5. Imagination effect.** After a case or success story, ask learners to **imagine** its outcome. This strengthens intuition and links parts of complex material.

**6. Isolation, then integration.** For a complex model with many tangled parts:
1. teach the simplest part alone, using examples, association and mnemonics;
2. teach the other parts one by one in rising complexity;
3. ask learners to summarise all parts in that order;
4. help them find how the parts relate;
5. let them rebuild the whole model themselves.`,
      diagram: {
        title: 'Isolation, then integration',
        mermaid: `flowchart LR
  P1[Part 1 alone] --> P2[Part 2 alone] --> P3[Part 3 alone]
  P3 --> S[Summarise in order]
  S --> L[Find the links]
  L --> W[Rebuild the whole model]`,
      },
      tryIt: {
        title: 'Two problems, one step apart',
        prompt:
          'Write one practice problem for your learners. Then write a second that is the same kind but one step harder. What exactly changed between them?',
      },
      card: [
        'Let learners set goals from their own needs.',
        'Pair unfamiliar theory with familiar examples.',
        'Problem completion: solve, praise, slightly harder.',
        'Keep sources together to avoid split attention.',
        'Complex models: one part at a time, then join them.',
      ],
      quiz: [
        [
          'After a learner solves a problem, the problem completion effect says you should…',
          ['Appreciate them and give a similar, slightly harder problem', 'Give a completely unrelated problem', 'Stop the session', 'Give the hardest problem in the book'],
          0,
          'A similar problem one step harder builds on the success just achieved.',
        ],
        [
          'Learners must read a manual, watch a video and check a website at the same time. What is the risk?',
          ['Split attention', 'Too little content', 'Rote learning', 'A narrative organiser'],
          0,
          'Combining several separate sources at once creates split attention.',
        ],
        [
          'In isolation then integration, what happens last?',
          ['Learners rebuild the whole model themselves', 'The teacher reads the definition', 'Learners memorise each part', 'The model is skipped'],
          0,
          'The final step is learners integrating all parts into the complete model.',
        ],
      ],
    },
  ],
  [
    ['Elaboration Theory recommends…', ['A general overview first, then specific detail', 'Detail first, overview never', 'Only exams', 'Random order'], 0, 'Generalisation followed by specification.', 'easy'],
    ['A KWL chart has columns for Know, Want and…', ['Learned', 'Lecture', 'Level', 'Leader'], 0, 'K-W-L: Know, Want, Learned.', 'easy'],
    ['Working memory can hold…', ['Only a little at a time', 'Unlimited information', 'Only images', 'Only numbers'], 0, 'Its limit is why overload causes forgetting.', 'easy'],
    ['Meeting SWOT, PESTLE and SOAR after already knowing Strategic Planning is…', ['Derivative subsumption', 'Combinatorial subsumption', 'Split attention', 'Skimming'], 0, 'New examples of an idea already held.', 'medium'],
    ['An empty Balanced Scorecard that learners fill from the bottom up is a…', ['Graphic organiser', 'Narrative organiser', 'Skimming organiser', 'KWL chart'], 0, 'It is a designed structure: a graphic organiser.', 'medium'],
    ['Spiral sequencing suits a course where…', ['Learners need the whole picture early', 'Each topic strictly needs the previous one', 'There is only one topic', 'There is no assessment'], 0, 'Spiral covers all topics simply first.', 'medium'],
    ['Video, slides and text presented in sync, saying the same thing in one place, prevent…', ['Split attention', 'Meaningful learning', 'Elaboration', 'Summarisation'], 0, 'Integrating sources prevents split attention.', 'medium'],
    ['Strategic architecture of the value chain added above basic Strategic Planning is…', ['Superordinate subsumption', 'Correlative subsumption', 'Derivative subsumption', 'Rote learning'], 0, 'A higher-level concept integrated with existing structure.', 'hard'],
    ['Why can reading a text slide aloud word for word increase cognitive load?', ['The same words in two channels are redundant', 'Audio is always harmful', 'Slides cannot hold text', 'Learners cannot read'], 0, 'Redundant duplicate channels add load.', 'hard'],
    ['A designer lets learners choose their own goals and topic order. Which strategy is this?', ['Need-based goal setting', 'Linear sequencing', 'Graphic organiser', 'Problem completion'], 0, 'Self-directed, need-based goal setting reduces stress and load.', 'hard'],
  ]
);
