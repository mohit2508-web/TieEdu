// Module 3 — Theories II: attention and motivation (book Unit 1 B, C, F, G, H; pp. 4-17).
import { idModule } from './helpers';

export const module3 = idModule(
  3,
  'Theories II: Attention and Motivation',
  'Getting learners in and keeping them: Gagné, Keller\'s ARCS, Bruner\'s discovery learning, the Keller Plan and learning by doing.',
  [
    {
      id: 'ild-l3-1',
      title: 'Gagné\'s nine events of instruction',
      summary: 'A dependable nine-step skeleton for any lesson, worked on conflict management.',
      simple:
        'Gagné gave nine steps that make almost any lesson work: catch attention, say the goal, recall what they know, teach, guide, let them try, give feedback, test, and help them use it later.',
      minutes: 11,
      learn: [
        'List Gagné\'s nine events in order',
        'Plan a lesson using all nine',
        'Choose an activity for each event',
      ],
      body: `**Robert Gagné** described nine events that good instruction passes through. The book works them on a session about **Conflict Management**:

| # | Event | In the conflict management session |
|---|---|---|
| 1 | **Gain attention** | Show a short video of a real workplace conflict and a third-party mediator resolving it |
| 2 | **Inform learners of the objectives** | State the goal: learn the strategies of conflict management |
| 3 | **Stimulate recall of prior learning** | Recap the previous topic, "Team Management: Collaboration and Conflict" |
| 4 | **Present the content** | A series of structured simulations, one per conflict-management strategy |
| 5 | **Provide learning guidance** | A step-by-step procedural guide for each strategy |
| 6 | **Elicit performance** | Learners resolve each case using the right strategy |
| 7 | **Provide feedback** | Detailed feedback on how each learner handled the conflict |
| 8 | **Assess performance** | MCQs, case analysis, opinion appraisal, learners design a simulation |
| 9 | **Enhance retention and transfer** | Learners teach the skill to peers on the same platform |

### Why it works

The nine events walk the learner from **"I'm curious"** to **"I can do it"** to **"I can use it again"**. If a lesson feels flat, check which event is missing; it is usually 1 (no hook), 6 (no practice) or 9 (no transfer).

> **Evidence note.** The book cites Edgar Dale for a claim that teaching others raises retention "by more than ninety percent". That number is not from research (see lesson 5). Teaching peers *is* a strong strategy; just don't quote the percentage.`,
      diagram: {
        title: 'Nine events',
        mermaid: `flowchart LR
  A[1 Attention] --> B[2 Objectives] --> C[3 Recall]
  C --> D[4 Present] --> E[5 Guide] --> F[6 Practise]
  F --> G[7 Feedback] --> H[8 Assess] --> I[9 Transfer]`,
      },
      tryIt: {
        title: 'Nine lines',
        prompt:
          'For your capstone topic, write one line for each of the nine events. Mark the one you would have skipped before this lesson.',
      },
      card: [
        'Attention, objectives, recall, present, guide.',
        'Practise, feedback, assess, transfer.',
        'Missing events are usually the hook, the practice or the transfer.',
      ],
      quiz: [
        [
          'Recapping "Team Management: Collaboration and Conflict" before the new session is which event?',
          ['Stimulate recall of prior learning', 'Gain attention', 'Provide feedback', 'Assess performance'],
          0,
          'Recalling the previous topic activates prior knowledge (event 3).',
        ],
        [
          'Learners teaching the skill to peers belongs to which event?',
          ['Enhance retention and transfer', 'Inform learners of objectives', 'Present the content', 'Gain attention'],
          0,
          'Event 9 is about retention and transfer, and peer teaching serves it.',
        ],
        [
          'Which event comes straight after "Provide learning guidance"?',
          ['Elicit performance', 'Assess performance', 'Gain attention', 'Stimulate recall'],
          0,
          'After guidance (5), learners practise: elicit performance (6).',
        ],
        [
          'A short video of a real workplace conflict at the start of the session is used to…',
          ['Gain attention', 'Assess performance', 'Provide feedback', 'Enhance transfer'],
          0,
          'An authentic, striking opening serves event 1: gain attention.',
        ],
      ],
    },
    {
      id: 'ild-l3-2',
      title: 'Keller\'s ARCS model: attention, relevance, confidence, satisfaction',
      summary: 'Four conditions for motivation, worked on a Design Thinking module.',
      simple:
        'People stay motivated when four things are true: something grabs their attention, it matters to them, they feel they can do it, and they feel good when they finish.',
      minutes: 10,
      learn: [
        'Explain each part of ARCS',
        'Design one activity for each part',
        'Diagnose a demotivating course with ARCS',
      ],
      body: `**John Keller's ARCS model** names four conditions for motivated learners:

- **Attention:** capture it, and keep it, with something new, for example a simulation-based method.
- **Relevance:** connect the inputs to the learners' professional background and what they already know.
- **Confidence:** build it through strength-focused interventions: Appreciative Inquiry, positive reinforcement, paraphrasing.
- **Satisfaction:** explain complex ideas clearly, match the process to learners, plan for retention, and join theory with practice.

### The book's worked example

A digital learning material on **Design Thinking** for students of an Entrepreneurship Development course:

| | What the designer did |
|---|---|
| **Attention** | An audio-visual on a community-based, low-cost housing project for rural people, built with Design Thinking |
| **Relevance** | Showed that Design Thinking drives innovation and entrepreneurial projects, and how PepsiCo, Starbucks, IBM, Google, Microsoft and Samsung use it |
| **Confidence** | A case on health and nutrition problems of rural women; learners write a problem statement, generate ideas, build prototypes, and receive appreciation and a creativity badge |
| **Satisfaction** | Collaborative product design, testing and re-engineering; peer-driven participatory assessment |`,
      tryIt: {
        title: 'ARCS check',
        prompt:
          'Think of a course that bored you. Which of A, R, C or S was missing? Write one change that would have fixed it.',
      },
      mistakes: [
        { mistake: 'Spending all effort on attention (flashy openings).', fix: 'Attention fades without relevance, confidence and satisfaction behind it.' },
      ],
      card: [
        'Attention: something new that captures and holds focus.',
        'Relevance: link to the learner\'s work and knowledge.',
        'Confidence: strength-focused support and appreciation.',
        'Satisfaction: clarity, practice and a sense of achievement.',
      ],
      quiz: [
        [
          'Giving learners a creativity badge after their prototypes builds mainly…',
          ['Confidence', 'Attention', 'Relevance', 'Split attention'],
          0,
          'Appreciation and recognition of real effort build confidence.',
        ],
        [
          'Showing how well-known companies use Design Thinking serves…',
          ['Relevance', 'Satisfaction', 'Confidence', 'Recall'],
          0,
          'It shows learners why the topic matters to their own goals.',
        ],
        [
          'Appreciative Inquiry and positive reinforcement are named in the book as tools for…',
          ['Confidence', 'Attention', 'Assessment', 'Sequencing'],
          0,
          'They are strength-focused interventions that build confidence.',
        ],
      ],
    },
    {
      id: 'ild-l3-3',
      title: 'Bruner\'s discovery learning',
      summary: 'Learners find principles themselves through problems, analysis, feedback and scaffolding.',
      simple:
        'Instead of telling learners the answer, give them a good problem and let them discover it. Support them while they try, help them link it to what they know, and let mistakes teach too.',
      minutes: 10,
      learn: [
        'Name the six strategies the book draws from Bruner',
        'Explain scaffolding and when to remove it',
        'Turn a "telling" lesson into a "discovery" lesson',
      ],
      body: `**Jerome Bruner** argued that learners understand best when they **discover** principles themselves. The book turns this into six strategies:

| Strategy | In practice |
|---|---|
| **Problem-solving** | Set challenging problems, for example a complex organisational problem solved with Design Thinking |
| **Learner management** | Learners work at their own pace and pattern, within a time frame |
| **Integrating and connecting** | Link new knowledge to old: while teaching the Balanced Scorecard, keep reminding learners of enterprise functions they know |
| **Information analysis and interpretation** | Ask learners to analyse and interpret, not memorise: find the critical success factors in a case |
| **Failure and feedback** | Learning also comes from analysing failure; the system praises success and explains what went wrong and how to fix it |
| **Scaffolding** | Live mentor support while learners try a new task, for example building their first SWOT or Balanced Scorecard |

### Scaffolding, then stepping back

Scaffolding on a building comes down when the walls can stand. In learning, the mentor's handholding should **reduce** as the learner gains skill; otherwise the learner never works alone.`,
      example: {
        title: 'Mentors on the portal',
        text: 'Some learners cannot develop a Balanced Scorecard or SWOT analysis for an organisation on their own. They connect online to mentors in the learning portal, who give guided instructions and handholding until the task is done.',
      },
      tryIt: {
        title: 'From telling to discovering',
        prompt:
          'Take a rule you usually state ("Always check the denominator first"). Write a short problem that lets learners discover the rule themselves, and one question you would ask if they get stuck.',
      },
      card: [
        'Discovery: learners find the principle through a good problem.',
        'Self-pacing, linking, analysing and learning from failure all support it.',
        'Scaffolding is temporary support that is reduced over time.',
      ],
      quiz: [
        [
          'Mentors giving handholding while learners build their first SWOT analysis is…',
          ['Scaffolding', 'Rote learning', 'Skimming', 'Linear sequencing'],
          0,
          'Live, temporary support during a new task is scaffolding.',
        ],
        [
          'Asking learners to find the critical success factors in a case, not memorise them, is…',
          ['Information analysis and interpretation', 'Learner management', 'Gain attention', 'Superordinate subsumption'],
          0,
          'The book asks learners to analyse and interpret rather than memorise the correct answer.',
        ],
        [
          'What should happen to scaffolding as the learner gains skill?',
          ['It should be reduced', 'It should increase', 'It should stay exactly the same', 'It should become a test'],
          0,
          'Support is removed step by step so the learner can work independently.',
        ],
      ],
    },
    {
      id: 'ild-l3-4',
      title: 'The Keller Plan: self-pacing and mastery',
      summary: 'Personalised instruction, and a ladder of strategies from "can remember" to "can create".',
      simple:
        'In the Keller Plan, each learner moves at their own speed and only goes on when they have mastered the current step. You match your help to where the learner is stuck.',
      minutes: 10,
      learn: [
        'Describe the Keller Plan (Personalised System of Instruction)',
        'Match a strategy to where a learner is stuck',
        'Explain what the evidence says about "learning styles"',
      ],
      body: `**Fred Keller's plan**, also called the **Personalised System of Instruction (PSI)**, lets learning resources, process and time frame vary with each learner's needs and abilities. In its original form learners work **at their own pace** and move to the next unit only after showing **mastery** of the current one. The book links it to LXD's aim of a comfortable journey for every learner.

### Match your help to where the learner is stuck

The book's table, based on the cognitive level a learner has reached:

| The learner… | Strategy |
|---|---|
| Can remember the terms but can't understand them | Clarify step by step; link to known practical examples and to existing knowledge |
| Understands but can't apply | Handholding and guided instruction during a real task |
| Applies but can't analyse | Compare two similar concepts with a Venn diagram: common and distinct features |
| Analyses but can't evaluate | Evaluate outcomes using a Situation Analysis Framework |
| Evaluates but can't create | Brainstorming, SCAMPER, Quality Circles, Mind Mapping, Six Thinking Hats |

> **Evidence note: learning styles.** The book also says to give "auditory" learners multimedia and "visual" learners diagrams. Studies have **not** found that matching teaching to a learner's preferred style improves results. What helps is using **words and pictures together for everyone** and matching the format to the content (a map for geography, a demo for a skill). Keep the Keller Plan's real strengths: **self-pacing and mastery**.`,
      tryIt: {
        title: 'Diagnose one learner',
        prompt:
          'Think of one learner who is stuck. Which row of the table describes them? Write the next activity you will give them.',
      },
      mistakes: [
        { mistake: 'Labelling learners "visual" or "auditory" and teaching each differently.', fix: 'Use rich formats for all, and match the format to the content, not the person.' },
        { mistake: 'Letting learners move on before they have mastered the step.', fix: 'Check mastery first; that is the heart of the Keller Plan.' },
      ],
      card: [
        'Keller Plan (PSI): self-paced, move on only after mastery.',
        'Match support to the level where the learner is stuck.',
        'Evidence: matching "learning styles" does not improve results.',
      ],
      quiz: [
        [
          'In the Keller Plan, a learner moves to the next unit when they…',
          ['Have shown mastery of the current unit', 'Have spent one week on it', 'Ask the teacher', 'Finish the textbook'],
          0,
          'Mastery before moving on is the core of the Personalised System of Instruction.',
        ],
        [
          'A learner can apply a concept but cannot analyse it. The book suggests…',
          ['Comparing two similar concepts with a Venn diagram', 'Repeating the definition', 'A final exam', 'Six Thinking Hats'],
          0,
          'Comparative analysis with a Venn diagram builds analysis.',
        ],
        [
          'What does research say about matching teaching to learners\' preferred learning styles?',
          ['It has not been shown to improve results', 'It always doubles results', 'It is required by law', 'It only works online'],
          0,
          'Matching styles is not supported by evidence; using words and pictures for everyone helps.',
        ],
      ],
    },
    {
      id: 'ild-l3-5',
      title: 'Edgar Dale and learning by doing',
      summary: 'Why active learning works, and the famous percentages that are not real.',
      simple:
        'People learn more when they do something with the material: explain it, write about it, teach it. But the well-known "10% of what you read, 90% of what you do" numbers are made up. Keep the idea, drop the numbers.',
      minutes: 9,
      learn: [
        'Explain why doing beats only listening',
        'Use three active strategies from the book',
        'Explain why the "Dale percentages" should not be quoted',
      ],
      body: `### The book's claim

The book cites **Edgar Dale** for this list:

- 10% of what they read
- 20% of what they hear
- 30% of what they see
- 50% of what they see and hear
- 70% of what they write and say
- 90% of what they do in a practical situation

> **Evidence note.** Edgar Dale's original *Cone of Experience* (1946) had **no percentages**. They were added by other people decades later and have never been found by research. The figures are suspiciously round, too. **Do not quote them.** The underlying idea is still sound: active learning (explaining, practising, teaching) beats passive listening.

### Three strategies the book builds on it

1. **Integrated audio and visual.** What learners hear matches what they see, so there is no split attention.
2. **Document, then narrate.** After a unit, learners write down the essence of what they learned and narrate it to peers. This is **retrieval and elaboration**, both well supported by research.
3. **Teach the peers.** Every learner teaches the content to others. Preparing to teach makes you organise the ideas; explaining reveals your gaps.

### Better words for the same idea

Instead of percentages, say: *"Learners remember more when they have to retrieve, explain and apply what they learned."*`,
      tryIt: {
        title: 'Swap passive for active',
        prompt:
          'Find one 10-minute stretch in your teaching where learners only listen. Replace it with one active task: explain to a partner, write a summary, or solve a problem.',
      },
      mistakes: [
        { mistake: 'Putting the "10%… 90%" pyramid on a slide.', fix: 'Say active learning helps, and cite retrieval practice or peer teaching instead.' },
      ],
      card: [
        'Dale\'s cone had no percentages; the numbers are invented.',
        'Active learning beats passive listening.',
        'Strong strategies: integrate audio and visual, document and narrate, teach peers.',
      ],
      quiz: [
        [
          'What is true about the "10% read … 90% do" percentages?',
          ['They are not from Dale or from research', 'They come from a large 1990s study', 'Dale measured them in 1946', 'They are exact for every learner'],
          0,
          'Dale\'s cone had no percentages; they were added later without evidence.',
        ],
        [
          'Learners writing the essence of a unit and narrating it to peers practise…',
          ['Retrieval and elaboration', 'Rote copying', 'Split attention', 'Skimming'],
          0,
          'Recalling and explaining in your own words are retrieval and elaboration.',
        ],
        [
          'Which statement keeps the sound idea without the invented numbers?',
          ['Learners remember more when they retrieve, explain and apply', 'Reading teaches exactly 10%', 'Listening is useless', 'Only videos work'],
          0,
          'Active retrieval and application is the evidence-based version.',
        ],
      ],
    },
  ],
  [
    ['Gagné\'s first event of instruction is…', ['Gain attention', 'Assess performance', 'Provide feedback', 'Enhance transfer'], 0, 'Instruction begins by gaining attention.', 'easy'],
    ['ARCS stands for Attention, Relevance, Confidence and…', ['Satisfaction', 'Structure', 'Speed', 'Summary'], 0, 'The fourth condition is satisfaction.', 'easy'],
    ['Discovery learning was proposed by…', ['Jerome Bruner', 'John Sweller', 'Robert Gagné', 'David Ausubel'], 0, 'Bruner\'s theory of discovery learning.', 'easy'],
    ['The Keller Plan is also called…', ['Personalised System of Instruction', 'Cognitive Load Theory', 'Elaboration Theory', 'Component Display Theory'], 0, 'PSI: self-paced mastery learning.', 'easy'],
    ['Detailed feedback on how each learner handled a conflict case is Gagné\'s event…', ['7, provide feedback', '1, gain attention', '3, stimulate recall', '9, enhance transfer'], 0, 'Feedback on performance is event 7.', 'medium'],
    ['Linking Design Thinking to learners\' future entrepreneurial projects serves which ARCS condition?', ['Relevance', 'Attention', 'Satisfaction', 'Confidence'], 0, 'It connects the content to learners\' goals.', 'medium'],
    ['The system explains why a learner failed and how to fix it. Which Bruner strategy?', ['Failure and feedback', 'Scaffolding', 'Learner management', 'Problem-solving'], 0, 'Learning from the analysis of failure.', 'medium'],
    ['A learner evaluates well but cannot create. The book suggests…', ['Brainstorming, SCAMPER, Mind Mapping or Six Thinking Hats', 'Repeating definitions', 'A Venn diagram', 'A longer lecture'], 0, 'Creativity techniques build the top level.', 'medium'],
    ['Why should the "Dale percentages" not be quoted?', ['They were invented later and are not research findings', 'Dale withdrew them in court', 'They are too low', 'They apply only to children'], 0, 'Dale\'s cone had no percentages.', 'hard'],
    ['A course offers auditory learners podcasts and visual learners diagrams only. What does evidence suggest?', ['Matching styles does not improve results; use words and pictures for all', 'This doubles results', 'It is the best possible design', 'Only podcasts work'], 0, 'Evidence does not support style matching.', 'hard'],
  ]
);
