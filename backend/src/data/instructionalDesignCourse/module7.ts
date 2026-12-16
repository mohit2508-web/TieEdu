// Module 7 — Design models II and evaluation (book Unit 2 D-H, J-L; Kirkpatrick and ORID; pp. 45-61).
import { idModule } from './helpers';

export const module7 = idModule(
  7,
  'Design Models II and Evaluation',
  'Eight more design models in brief, then how to judge a programme with Kirkpatrick\'s four levels and an ORID debrief.',
  [
    {
      id: 'ild-l7-1',
      title: 'Kemp and Dick & Carey: the detailed planners',
      summary: 'Kemp\'s nine elements and Dick & Carey\'s ten components, worked on brand management and OD.',
      simple:
        'Some models are long checklists that make sure nothing is forgotten: the problem, the goals, the content, the objectives, the order, the strategy, the delivery, the tests and the resources.',
      minutes: 11,
      learn: [
        'List Kemp\'s nine design elements',
        'Describe Dick & Carey\'s ten components',
        'Know when a detailed model is worth the effort',
      ],
      body: `### Kemp model (Kemp, Morrison and Ross, 1994)

Nine elements, which can be worked in any order:
1. Identify the instructional problem
2. Specify the goals of the programme
3. Identify the content and analyse the tasks
4. Specify learners' objectives
5. Sequence content logically within each unit
6. Design strategies to reach the objectives
7. Plan the message and delivery
8. Develop evaluation instruments
9. Select resources to support the activities

**The book's example: Strategic Brand Management.** Instructions should be realistic (real industry incidents), activate foundational knowledge of advertising and PR, demonstrate through role plays, and let learners apply new skills. Task analysis: product, target segment, its psychological needs, what satisfies them, and linking those to brand personality. Units: concept of branding → personality, image, equity, value → positioning and repositioning → brand architecture. Assessment uses Kirkpatrick's model.

### Dick & Carey model (Walter Dick and Lou Carey, 1978)

Ten components: identify goals → instructional analysis → entry behaviours and learner characteristics → performance objectives → criterion-referenced test items → instructional strategy → select materials → formative evaluation → revise → summative evaluation.

**The book's example: Organisational Development.** Goals include recalling OB knowledge, integrating OD inputs, organising interventions into categories and elaborating with success stories and role plays. Performance objectives: identify situations needing an OD intervention, select and administer it with precision, and evaluate its effect.

### When is a detailed model worth it?

For a long, high-stakes programme with a team (a 300-hour course, a company-wide rollout), yes. For a one-hour session, ADDIE or Backward Design is enough.`,
      tryIt: {
        title: 'Performance objectives',
        prompt:
          'Write two performance objectives for your capstone in the Dick & Carey style: "The learners shall be able to…" followed by a visible action.',
      },
      card: [
        'Kemp: nine elements, not strictly in order.',
        'Dick & Carey: ten components, from goals to summative evaluation.',
        'Use detailed models for long, high-stakes programmes.',
      ],
      quiz: [
        [
          'Who developed the Kemp model, according to the book?',
          ['Jerrold Kemp, Gary Morrison and Steven Ross', 'Walter Dick and Lou Carey', 'Grant Wiggins and Jay McTighe', 'Michael Allen'],
          0,
          'The book credits Kemp, Morrison and Ross (1994).',
        ],
        [
          'Which component comes last in the Dick & Carey model?',
          ['Develop and conduct summative evaluation', 'Identify instructional goals', 'Write performance objectives', 'Select materials'],
          0,
          'Summative evaluation is component 10.',
        ],
        [
          '"Learners shall be able to select an appropriate OD intervention for an organisational need" is a…',
          ['Performance objective', 'Prerequisite', 'Rubric', 'Advance organiser'],
          0,
          'It states an observable performance learners must achieve.',
        ],
      ],
    },
    {
      id: 'ild-l7-2',
      title: 'Gerlach & Ely, Knirk & Gustafson, Hannafin & Peck',
      summary: 'Three more models: groups, time and space; problem determination; needs assessment.',
      simple:
        'These three models add useful habits: plan the groups, time and space for learning; start by defining the real performance gap; and keep revising materials from learner feedback.',
      minutes: 10,
      learn: [
        'Name what each of the three models adds',
        'Plan time, space and groups for a session',
      ],
      body: `### Gerlach & Ely (Vernon S. Gerlach and Donald P. Ely)

Ten steps: content → objectives → entry behaviour → strategy → **organisation of groups** → **allocation of time** → **allocation of space** → resources → analysis of feedback → evaluation of performance. Its special value is planning the **practical setting**.

The book's example is a **300-hour Strategic Planning and Management** course: tools such as SWOT, SOAR, VRIO, the Balanced Scorecard, Hoshin Kanri and a Situation Analysis Framework; learners grouped by preference (theorists, pragmatists, reflectors, activists); delivered in classrooms, organisations, at home and on Google Meet; feedback through ORID; evaluation through Kirkpatrick.

### Knirk & Gustafson (1986)

(The book writes "Kirk"; the authors are **Frederick G. Knirk and Kent L. Gustafson**.) Three stages:
- **Problem determination:** identify problems, performance gaps, learners' entry behaviour, and the instructional goal.
- **Design:** objectives and strategies.
- **Development:** build, implement and test materials, analyse results, revise.

Example: learners cannot grasp OD interventions and change-management models, so they cannot write their dissertation. They prefer learning by doing, so the strategy is cases, theory-practice links, and learning from experience.

### Hannafin & Peck

Three stages: **needs assessment → design → development and implementation**, with feedback from learners analysed and used to rectify materials throughout.`,
      tryIt: {
        title: 'Time, space, groups',
        prompt:
          'For your 60-minute capstone session, write: how many minutes for each part, where it happens, and how learners will be grouped.',
      },
      card: [
        'Gerlach & Ely: plan groups, time and space.',
        'Knirk & Gustafson: start from the real problem and performance gap.',
        'Hannafin & Peck: needs, design, then develop with constant revision.',
      ],
      quiz: [
        [
          'Which model explicitly includes allocation of time and space as steps?',
          ['Gerlach & Ely', 'Knirk & Gustafson', 'Hannafin & Peck', 'Backward Design'],
          0,
          'Gerlach & Ely list organisation of groups, allocation of time and allocation of space.',
        ],
        [
          'Knirk & Gustafson\'s first stage is…',
          ['Problem determination', 'Summative evaluation', 'Media selection', 'Branding'],
          0,
          'Problem determination identifies problems and performance gaps.',
        ],
        [
          'What is the correct name of the model the book calls "Kirk and Gustafson"?',
          ['Knirk and Gustafson', 'Kirkpatrick and Gustafson', 'Kemp and Gustafson', 'Kolb and Gustafson'],
          0,
          'Frederick G. Knirk and Kent L. Gustafson.',
        ],
      ],
    },
    {
      id: 'ild-l7-3',
      title: 'Cyclic Inquiry, ECLASS and Criterion-Referenced Instruction',
      summary: 'Ask-investigate-create-discuss-reflect; explain-clarity-look-act-share-submit; Mager and Pipe.',
      simple:
        'Three more ways to plan: let learners ask and investigate their own questions; walk them through an assignment step by step; or start from the exact job skills they need and test only those.',
      minutes: 11,
      learn: [
        'Run a Cyclic Inquiry cycle',
        'Structure an assignment with ECLASS',
        'Write criterion-referenced objectives',
      ],
      body: `### Cyclic Inquiry (Bruce, Davidson and Bishop, University of Illinois)

**Ask → Investigate → Create → Discuss → Reflect.** Facilitators spark curiosity; learners frame questions, investigate with open resources and interviews, synthesise a new concept, share it, and reflect on the whole process.
*Example:* the "Poverty Cycle" in remote rural areas. Learners find causative factors, link them into a concept of the cause of the poverty cycle, share and reflect.

### ECLASS (Steven M. Gerson, Johnson County Community College)

Six steps: **Explain** the topic → give **Clarity** on the assignment → let learners **Look** at similar work → **Act** on the practical part → **Share** with peers → **Self-evaluate and Submit**.
*Example:* a SWOT assignment. Explain what SWOT is and why it matters; clarify objectives and how to collect primary data; show similar assignments; learners do primary research; discuss on a peer forum; then self-evaluate, fill gaps and submit.

### Criterion-Referenced Instruction (Robert Mager and Peter Pipe)

Four components: **goal and task analysis → performance objectives → criterion-referenced testing → development of objective-based modules**. Its principles: objectives are tied to real job skills; each objective has a verifiable outcome; learners practise only what they still lack; feedback is unbiased; learners may change sequence and pace.
*Example:* a veteran content writer with no management qualification but a talent for spotting product USPs gets a personalised course on advertisement management. Criterion: a storyboard showing every component of brand promotion.`,
      tryIt: {
        title: 'One criterion',
        prompt:
          'Write one objective for your capstone and the exact criterion that will show it is met (for example, "a storyboard that includes all five campaign stages").',
      },
      card: [
        'Cyclic Inquiry: ask, investigate, create, discuss, reflect.',
        'ECLASS: explain, clarity, look, act, share, self-evaluate and submit.',
        'CRI: job-linked objectives, verifiable criteria, practise only the gaps.',
      ],
      quiz: [
        [
          'In ECLASS, showing learners similar completed assignments is the step called…',
          ['Look', 'Act', 'Share', 'Explain'],
          0,
          'Look: exemplification through similar assignments.',
        ],
        [
          'Criterion-Referenced Instruction was developed by…',
          ['Robert Mager and Peter Pipe', 'Bruce, Davidson and Bishop', 'Steven M. Gerson', 'Gerlach and Ely'],
          0,
          'Mager and Pipe developed CRI.',
        ],
        [
          'In Cyclic Inquiry, what comes after Investigate?',
          ['Create', 'Ask', 'Reflect', 'Submit'],
          0,
          'Ask, Investigate, Create, Discuss, Reflect.',
        ],
      ],
    },
    {
      id: 'ild-l7-4',
      title: 'Kirkpatrick\'s four levels of evaluation',
      summary: 'Reaction, learning, behaviour, results: how to know if training worked.',
      simple:
        'To judge a course, ask four questions in order: did learners like it, did they learn it, do they now act differently, and did that change bring real results?',
      minutes: 10,
      learn: [
        'Name Kirkpatrick\'s four levels in the standard order',
        'Choose a measure for each level',
        'Explain why level 1 alone is not enough',
      ],
      body: `**Donald Kirkpatrick's model** is the most widely used way to evaluate training. The book uses it in several models (Kemp, Gerlach & Ely). The standard order is:

| Level | Question | How to measure it |
|---|---|---|
| **1. Reaction** | Did learners find it useful and engaging? | Feedback during and after the session |
| **2. Learning** | Did they gain the knowledge and skill? | Tests, practical tasks, before-and-after comparison |
| **3. Behaviour** | Do they now do the job differently? | Observation at work weeks later, manager reports |
| **4. Results** | Did that change improve outcomes? | Sales, quality, fewer errors, faster service |

> **Note on the book's table.** The book lists the levels as Reaction, Learning, *Outcome*, then *Behavioural change*. In Kirkpatrick's model, **behaviour (level 3) comes before results (level 4)**: people must act differently before the organisation sees results.

### Why level 1 is not enough

"Smile sheets" are easy to collect and often positive, but a learner can enjoy a session and change nothing. Plan at least one measure at level 2 and one at level 3. Ideally, plan from level 4 backwards: what result do we want, what behaviour produces it, what learning enables that behaviour?`,
      diagram: {
        title: 'Four levels, each built on the one below',
        mermaid: `flowchart BT
  R[1 Reaction] --> L[2 Learning]
  L --> B[3 Behaviour]
  B --> S[4 Results]`,
      },
      tryIt: {
        title: 'One measure per level',
        prompt:
          'For your capstone, write one measure for each of the four levels. Which one will be hardest to collect, and how will you get it?',
      },
      card: [
        'Reaction → Learning → Behaviour → Results.',
        'Behaviour comes before results.',
        'Do not stop at smile sheets; measure learning and behaviour.',
      ],
      quiz: [
        [
          'Observing whether supervisors give better feedback at work a month later measures which level?',
          ['Behaviour', 'Reaction', 'Learning', 'Results'],
          0,
          'Changed on-the-job behaviour is level 3.',
        ],
        [
          'In Kirkpatrick\'s standard model, which comes first: behaviour or results?',
          ['Behaviour (level 3), then results (level 4)', 'Results, then behaviour', 'They are the same level', 'Neither is measured'],
          0,
          'People must act differently before results appear.',
        ],
        [
          'Why is a positive feedback form (level 1) not enough?',
          ['Learners may enjoy a session and still change nothing', 'Feedback forms are illegal', 'Level 1 is the hardest to collect', 'It measures sales'],
          0,
          'Reaction does not prove learning, behaviour change or results.',
        ],
      ],
    },
    {
      id: 'ild-l7-5',
      title: 'ORID: a debrief that turns reactions into decisions',
      summary: 'Objective, Reflective, Interpretive, Decisional questions after any session.',
      simple:
        'After a session, ask four kinds of question in order: what happened, how did you feel about it, what does it mean, and what will you do now?',
      minutes: 7,
      learn: [
        'Ask ORID questions in the right order',
        'Use ORID to collect useful feedback',
      ],
      body: `**ORID** (from the Technology of Participation method) helps people move from facts to feelings to meaning to action. The book uses it to elicit and analyse learners' feedback.

| Level | Question type | Example questions |
|---|---|---|
| **O, Objective** | Facts learners know | What topics did we cover? What did you see in the case? |
| **R, Reflective** | Feelings and reactions | What did you like or dislike? Where did you feel confident? |
| **I, Interpretive** | Meaning, issues, challenges | What was hard? Why do you think that was? |
| **D, Decisional** | Decisions and responses | What will you do differently next week? |

### Why the order matters

Jumping straight to "What will you do?" gets vague answers. Starting with facts gives everyone the same ground; feelings come out safely; meaning follows; then decisions are concrete.`,
      tryIt: {
        title: 'Four questions',
        prompt:
          'Write one O, one R, one I and one D question to end your capstone session.',
      },
      card: [
        'Objective → Reflective → Interpretive → Decisional.',
        'Facts first, then feelings, meaning and action.',
      ],
      quiz: [
        [
          '"What will you do differently next week?" is which ORID level?',
          ['Decisional', 'Objective', 'Reflective', 'Interpretive'],
          0,
          'Decisional questions ask for decisions or responses.',
        ],
        [
          '"What did you like or dislike about the session?" is…',
          ['Reflective', 'Objective', 'Decisional', 'Interpretive'],
          0,
          'Reflective questions ask how learners felt.',
        ],
      ],
    },
  ],
  [
    ['Kemp\'s model has how many design elements?', ['Nine', 'Four', 'Twelve', 'Two'], 0, 'Nine elements.', 'easy'],
    ['Dick & Carey\'s model was developed in…', ['1978', '2020', '1850', '1999'], 0, 'The book says 1978.', 'easy'],
    ['Kirkpatrick\'s first level is…', ['Reaction', 'Results', 'Behaviour', 'Learning'], 0, 'Level 1 is reaction.', 'easy'],
    ['ORID stands for Objective, Reflective, Interpretive and…', ['Decisional', 'Digital', 'Directive', 'Descriptive'], 0, 'The D is decisional.', 'easy'],
    ['A model that plans organisation of groups, time and space is…', ['Gerlach & Ely', 'Cyclic Inquiry', 'Kirkpatrick', 'ECLASS'], 0, 'Gerlach & Ely.', 'medium'],
    ['Learners frame questions, investigate, build a concept, discuss and reflect. Which model?', ['Cyclic Inquiry', 'ADDIE', 'Kemp', 'CRI'], 0, 'Ask, investigate, create, discuss, reflect.', 'medium'],
    ['Fewer customer complaints after a service training programme is evidence at which Kirkpatrick level?', ['Results', 'Reaction', 'Learning', 'Behaviour'], 0, 'Organisational outcomes are level 4.', 'medium'],
    ['In CRI, learners practise…', ['Only the skills they still lack', 'Every skill equally', 'Nothing practical', 'Only theory'], 0, 'Practise only what is needed and not yet mastered.', 'medium'],
    ['The book lists Kirkpatrick\'s levels with outcome before behavioural change. What is the standard order?', ['Reaction, learning, behaviour, results', 'Results, behaviour, learning, reaction', 'Learning, reaction, results, behaviour', 'Behaviour, reaction, learning, results'], 0, 'Behaviour comes before results.', 'hard'],
    ['A one-hour workshop needs a plan. Which is the most sensible choice?', ['A light model such as ADDIE or Backward Design', 'All ten Dick & Carey components in full', 'No plan at all', 'A 300-hour Gerlach & Ely plan'], 0, 'Detailed models suit long, high-stakes programmes.', 'hard'],
  ]
);
