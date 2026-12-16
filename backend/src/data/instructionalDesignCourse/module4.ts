// Module 4 — Theories III: learning by doing and together (book Unit 1 I, J, K, L, M, N, S; pp. 18-38).
import { idModule } from './helpers';

export const module4 = idModule(
  4,
  'Theories III: Learning by Doing and Together',
  'Apprenticeship, flexibility, generative and action learning, problem-based and collaborative learning, and goal-based scenarios.',
  [
    {
      id: 'ild-l4-1',
      title: 'Cognitive apprenticeship: watch, try, reflect, explore',
      summary: 'Six steps from Collins, Brown and Newman for teaching a skill the way a master teaches an apprentice.',
      simple:
        'A master shows the skill, the learner copies it with coaching, then tries again with support, explains what they did, compares it with the master\'s version, and finally finds new ways to do it better.',
      minutes: 10,
      learn: [
        'List the six steps of cognitive apprenticeship in order',
        'Tell coaching apart from scaffolding',
        'Plan a skill lesson using all six steps',
      ],
      body: `Tailors, carpenters and musicians have always learned by **apprenticeship**: watching a master, then doing it with the master nearby. **Collins, Brown and Newman** applied the same idea to thinking skills. The book's example skill is **designing a brand architecture**:

| Step | What happens |
|---|---|
| **1. Modelling** | The mentor demonstrates the task; learners watch with deep focus |
| **2. Coaching** | Learners replicate it; the mentor points out what was good and the areas of improvement |
| **3. Scaffolding** | Learners do it again, now with active handholding *during* the task |
| **4. Articulation** | Learners explain and narrate what they did and why |
| **5. Reflection** | Learners compare their work with the mentor's demonstration and note the differences |
| **6. Exploration** | Learners look for new ways to make the method even better |

### Coaching vs scaffolding

- **Coaching** is feedback **after** the attempt: what went well, what to improve.
- **Scaffolding** is support **while** the learner is doing it, reduced as skill grows.

> **Steps 4 and 5 are the ones most often skipped.** Without articulation and reflection, learners copy the master without knowing why it works.`,
      diagram: {
        title: 'From watching to exploring',
        mermaid: `flowchart LR
  M[Modelling] --> C[Coaching] --> S[Scaffolding]
  S --> A[Articulation] --> R[Reflection] --> E[Exploration]`,
      },
      tryIt: {
        title: 'Six steps for one skill',
        prompt:
          'Choose a skill you teach (writing a formula in Excel, giving feedback, drawing a circuit). Write one sentence for each of the six steps.',
      },
      card: [
        'Modelling, coaching, scaffolding, articulation, reflection, exploration.',
        'Coaching = feedback after; scaffolding = support during.',
        'Articulation and reflection turn copying into understanding.',
      ],
      quiz: [
        [
          'Learners compare their own work with the mentor\'s demonstration to find the differences. Which step is this?',
          ['Reflection', 'Modelling', 'Coaching', 'Exploration'],
          0,
          'Reflection is the comparative analysis between the learner\'s performance and the original demonstration.',
        ],
        [
          'What is the difference between coaching and scaffolding?',
          ['Coaching gives feedback after the attempt; scaffolding supports during it', 'They are the same', 'Scaffolding happens before the demonstration', 'Coaching is only for experts'],
          0,
          'In the book, coaching follows the learner\'s attempt; scaffolding is handholding during the task.',
        ],
        [
          'Which step comes first?',
          ['Modelling', 'Articulation', 'Exploration', 'Reflection'],
          0,
          'The mentor demonstrates the skill first (modelling).',
        ],
        [
          'Looking for new ways to improve the precision of the method is…',
          ['Exploration', 'Coaching', 'Modelling', 'Articulation'],
          0,
          'Exploration is the final step, where learners go beyond the original method.',
        ],
      ],
    },
    {
      id: 'ild-l4-2',
      title: 'Cognitive flexibility: one idea, many examples',
      summary: 'Spiro, Feltovich and Coulson: teach complex ideas through varied cases from real life.',
      simple:
        'A hard idea becomes clear when you see it in many different situations. Give several examples from different parts of life, real cases and challenging problems, and always connect them to what learners already know.',
      minutes: 9,
      learn: [
        'Explain why several varied examples beat one perfect one',
        'Use challenge and real cases to deepen understanding',
        'Link new inputs to learners\' existing knowledge',
      ],
      body: `**Cognitive Flexibility Theory** (Spiro, Feltovich and Coulson) is about **complex, messy** knowledge: the kind that looks different in every real situation. The book draws four strategies from it:

**I. Many examples from different perspectives.** Give several practical examples for each theoretical idea, close to learners' personal and professional lives.

**II. Present inputs as a challenge.** Engage learners in solving critical, complex problems. In a session on Design Thinking, learners meet underprivileged rural people, diagnose their problems with empathy, generate humane ideas, choose the most feasible and cost-effective one, and design a prototype.

**III. Learn from multiple case studies and real scenarios**, so learners see how one concept works in different settings. Example: a case of how the product planning and marketing departments collaborated to launch a new product, from which learners find the critical success factors.

**IV. Never isolate new inputs from what learners know.** Present the Balanced Scorecard only once learners understand the enterprise functions it is built on: learning and development, internal business process, customer relationship and financial management.`,
      example: {
        title: 'Three faces of scaffolding',
        text: 'A learner knows the theory of scaffolding. The designer gives three examples: a senior farmer guiding a junior farmer in a paddy field; a mother guiding her daughter in cooking a traditional dish; a coach supporting a managing director through a difficult project. Each is scaffolding; together they make the idea flexible.',
      },
      tryIt: {
        title: 'Three settings',
        prompt:
          'Take one concept from your subject. Write three short examples of it from three different parts of life: home, work, and the news.',
      },
      card: [
        'Complex ideas need many varied examples, not one.',
        'Present learning as a challenge to solve.',
        'Use several real cases to show one concept in many settings.',
        'Always connect new inputs to what learners know.',
      ],
      quiz: [
        [
          'The farmer, mother and coach examples all illustrate one idea. What is the purpose of using three?',
          ['To make the concept flexible across different settings', 'To fill time', 'To test memory', 'To replace the definition'],
          0,
          'Multiple perspectives make a complex concept usable in different situations.',
        ],
        [
          'Why does the book present the Balanced Scorecard only after enterprise functions are understood?',
          ['New inputs should never be isolated from existing knowledge', 'The Scorecard is unimportant', 'It is easier to forget', 'It is part of the exam only'],
          0,
          'Strategy IV: integrate new inputs with what learners already know.',
        ],
        [
          'Cognitive flexibility theory is most useful for…',
          ['Complex knowledge that looks different in different situations', 'Memorising a single phone number', 'Copying text', 'Simple yes/no facts'],
          0,
          'It addresses ill-structured, complex domains.',
        ],
      ],
    },
    {
      id: 'ild-l4-3',
      title: 'Wittrock\'s Generative Learning: recall, integrate, organise, elaborate',
      summary: 'Learners build meaning themselves in four moves, worked on teaching Design Thinking.',
      simple:
        'Learners understand best when they make the meaning themselves: first they recall what they know, then link the new idea to it, then sort it into parts, then explain it in their own examples or stories.',
      minutes: 10,
      learn: [
        'Name the four moves of generative learning',
        'Use "clues" to help learners recall',
        'Design an elaboration task',
      ],
      body: `**Merlin Wittrock's Generative Learning Theory** says learners are not empty containers: they **generate** understanding by connecting new information with what is already in their memory. The book works it on a session teaching **Design Thinking**:

| Move | Strategy |
|---|---|
| **Recall** | Before explaining Design Thinking, learners recall competencies they already know (empathy, creative thinking, critical thinking, problem solving) |
| **Integration** | The designer gives an overview of Design Thinking and links each of those competencies to a phase of it |
| **Organisation** | Learners analyse the concept and process, and list the features that help organisations and customers |
| **Elaboration** | Learners write their own success stories about Design Thinking solving social problems |

### The "clue" technique for recall

Instead of naming each competency, the designer describes its features **without the name** ("You notice how another person feels and see the problem from their side…"). Learners analyse the description and name the competency themselves. Recall by clue is stronger than being told.

> **Evidence note.** Generating answers yourself (the *generation effect*) and explaining with your own examples (*elaboration*) are among the best-supported learning strategies in research.`,
      tryIt: {
        title: 'Write a clue',
        prompt:
          'Pick a term your learners met earlier. Describe it in two lines without using its name, so learners can work out what it is.',
      },
      card: [
        'Recall: activate what learners know, ideally through clues.',
        'Integration: link each known idea to the new one.',
        'Organisation: learners analyse and sort the new idea.',
        'Elaboration: learners create their own examples or stories.',
      ],
      quiz: [
        [
          'Learners writing their own success stories about Design Thinking is…',
          ['Elaboration', 'Recall', 'Integration', 'Modelling'],
          0,
          'Creating your own examples or stories is elaboration.',
        ],
        [
          'Describing a competency\'s features without naming it, so learners identify it, is the technique of…',
          ['Clues for recall', 'Split attention', 'Linear sequencing', 'Reflection'],
          0,
          'The book calls this the technique of "clue" to recall stored knowledge.',
        ],
        [
          'Linking empathy, creativity and critical thinking to the phases of Design Thinking is…',
          ['Integration', 'Organisation', 'Elaboration', 'Exploration'],
          0,
          'Integration connects existing knowledge with the new concept.',
        ],
      ],
    },
    {
      id: 'ild-l4-4',
      title: 'Action learning and problem-based learning',
      summary: 'Revans\' learning sets and Barrows\' problem-first approach.',
      simple:
        'Give a group a real problem and let them work it out together, reflect on how they are working, try their solution and improve it. Learners build both the answer and their own thinking skills.',
      minutes: 11,
      learn: [
        'Describe Revans\' action learning cycle',
        'Explain the features and benefits of problem-based learning',
        'Write a problem that drives learning',
      ],
      body: `### Action learning (Reginald Revans)

Learners solve **real problems in small groups** ("action learning sets"). The book's principles: learners gain experience by tackling real, complex problems; learning is voluntary and driven by intent; it is highly social, with collaboration and conflict resolution; it takes time (typically **four to nine months**); and growing the person matters as much as solving the problem.

The process: **describe the problem → discuss it → assess the group process → evaluate the outcome → re-evaluate the process.**

### Problem-based learning (Howard Barrows)

The **problem comes first** and the learning is organised around solving it. Problems motivate learners, show whether they understood the topic, illustrate the concept realistically, and draw out creative thinking, critical thinking, decision making and problem solving. PBL builds empathy for the people with the problem, self-directed learning, and links well with collaborative, discovery and inquiry-based learning.`,
      example: {
        title: 'Absenteeism and turnover',
        text: 'A group of learners is asked to solve a real organisational problem of high absenteeism and employee turnover. They write a consolidated problem statement with root causes, discuss solutions, reflect on their group process, test their "prototype strategy" in the organisation, and then keep it or re-engineer it based on feedback.',
      },
      tryIt: {
        title: 'Write a driving problem',
        prompt:
          'Write one real problem from your learners\' world that cannot be solved without the topic you teach. Keep it to three sentences and do not hint at the method.',
      },
      card: [
        'Action learning: real problems, small groups, reflection on process.',
        'Cycle: describe, discuss, assess process, evaluate outcome, re-evaluate.',
        'PBL: the problem comes first and organises the learning.',
        'Both build thinking skills as well as answers.',
      ],
      quiz: [
        [
          'In action learning, what does the group reflect on as well as the solution?',
          ['Its own group process', 'The teacher\'s salary', 'The textbook price', 'Nothing else'],
          0,
          'Assessing and re-evaluating the group process is part of the cycle.',
        ],
        [
          'In problem-based learning, the problem…',
          ['Comes first and drives the learning', 'Comes only in the final exam', 'Is solved by the teacher', 'Is optional'],
          0,
          'PBL organises learning around solving the problem.',
        ],
        [
          'How long does the book say a typical action learning programme lasts?',
          ['Four to nine months', 'One hour', 'One day', 'Five years'],
          0,
          'The book states four to nine months.',
        ],
      ],
    },
    {
      id: 'ild-l4-5',
      title: 'Collaborative learning',
      summary: 'May and Doob\'s five features of learning together, worked on resistance to change.',
      simple:
        'People learn well together when everyone helps each other, talks face to face, depends on the group, takes personal responsibility and keeps the group working well.',
      minutes: 8,
      learn: [
        'Name the five features of collaborative learning',
        'Set ground rules for a peer discussion',
        'Tell group work apart from collaborative learning',
      ],
      body: `**Mark May and Leonard Doob's** work on cooperation and competition is the base of the book's collaborative learning strategy. Five features:

1. **Interpersonal and collaborative skills:** each learner supports the others.
2. **Face-to-face interaction:** learners discuss and summarise ideas aloud, valuing differences.
3. **Beneficial interdependence:** the task needs everyone; roles and coordination matter.
4. **Individual responsibility:** every member contributes; no passengers.
5. **Group interaction processing:** the group reflects on how it is working together.

### Group work is not automatically collaboration

Four people sitting together while one does the task is **group work**, not collaborative learning. Collaboration needs **interdependence** and **individual responsibility** built into the task.`,
      example: {
        title: 'Resistance to a change initiative',
        text: 'In a peer discussion forum, learners tackle "Resistance of employees to a demand-driven change initiative". The rules: help each other find the best strategy, everyone states their own view, value integrating opinions, contribute to the common goal, and respect opinions different from your own.',
      },
      tryIt: {
        title: 'Five rules',
        prompt:
          'Write five ground rules for a group task in your class, one for each feature of collaborative learning.',
      },
      card: [
        'Five features: support, face-to-face, interdependence, responsibility, group processing.',
        'Interdependence and individual responsibility separate collaboration from mere group work.',
      ],
      quiz: [
        [
          'Which feature means every member must actively contribute?',
          ['Individual responsibility', 'Face-to-face interaction', 'Skimming', 'Modelling'],
          0,
          'Individual responsibility means no member is a passenger.',
        ],
        [
          'Four people sit together but one does all the work. What is missing?',
          ['Interdependence and individual responsibility', 'A bigger room', 'A test', 'A lecture'],
          0,
          'Without them it is group work, not collaborative learning.',
        ],
      ],
    },
    {
      id: 'ild-l4-6',
      title: 'Goal-based scenarios: learning inside a simulation',
      summary: 'Schank\'s approach: learners pursue a goal in a realistic role play until they succeed.',
      simple:
        'Put learners in a realistic situation with a clear goal, for example a manager settling a dispute with distributors. They keep practising, with guidance, until they reach the goal, and the skill becomes theirs.',
      minutes: 9,
      learn: [
        'Describe a goal-based scenario',
        'Design one for a negotiation skill',
        'Explain why repeated practice in a scenario builds skill',
      ],
      body: `**Goal-Based Scenarios** (Schank, Berman and Macpherson) put learners in a **simulated, goal-oriented situation** where they learn by doing: applying skills and knowledge again and again until the goal is reached. Facilitators guide and give feedback when asked. The aim is **procedural knowledge and process skills**.

### The book's scenario: conflict management and negotiation

- The learner plays a **manager of an FMCG company**.
- Peer learners play the company's **distributors**.
- The conflict: sales through distributors are low. Management blames distributors for poor performance; distributors blame the company's low commission.
- The learner's goal: **resolve the conflict** using negotiation and conflict-management strategies.
- They keep practising until the conflict is resolved.

### Why it works

The goal gives purpose; the scenario gives realism; repetition builds fluency. Learners use the skill in conditions close to the real job.`,
      diagram: {
        title: 'Goal-based scenario loop',
        mermaid: `flowchart LR
  G[Clear goal] --> T[Try a strategy in the scenario]
  T --> F[Feedback from facilitator and peers]
  F --> D{Goal reached?}
  D -- No --> T
  D -- Yes --> S[Skill consolidated]`,
      },
      tryIt: {
        title: 'Write a scenario card',
        prompt:
          'Write a scenario card for a skill you teach: the learner\'s role, the other roles, the conflict or problem, and the goal that ends the scenario.',
      },
      card: [
        'A realistic scenario with a clear goal.',
        'Learners practise until the goal is reached, with guidance on request.',
        'Builds procedural knowledge and process skills.',
      ],
      quiz: [
        [
          'In the book\'s scenario, what do the peer learners play?',
          ['The company\'s distributors', 'The examiners', 'The customers\' children', 'The auditors'],
          0,
          'Peers play distributors so the learner can practise negotiation.',
        ],
        [
          'When does a goal-based scenario end?',
          ['When the learner reaches the goal', 'After exactly ten minutes', 'When the teacher lectures', 'When the first attempt fails'],
          0,
          'Learners keep practising until the goal, here resolving the conflict, is achieved.',
        ],
        [
          'Goal-based scenarios mainly build…',
          ['Procedural knowledge and process skills', 'Memory for dates', 'Handwriting', 'Typing speed only'],
          0,
          'The theory aims at procedural knowledge and process management skills.',
        ],
      ],
    },
  ],
  [
    ['The first step of cognitive apprenticeship is…', ['Modelling', 'Exploration', 'Reflection', 'Articulation'], 0, 'The mentor demonstrates first.', 'easy'],
    ['Generative learning\'s four moves are recall, integration, organisation and…', ['Elaboration', 'Evaluation', 'Exploration', 'Examination'], 0, 'Elaboration is the fourth move.', 'easy'],
    ['Action learning was developed by…', ['Reginald Revans', 'Howard Barrows', 'David Merrill', 'John Keller'], 0, 'Revans developed action learning.', 'easy'],
    ['In problem-based learning, what drives the learning?', ['A real problem presented first', 'The final exam', 'A lecture', 'A textbook index'], 0, 'The problem comes first.', 'easy'],
    ['Learners narrate and explain what they did and why. Which apprenticeship step?', ['Articulation', 'Modelling', 'Coaching', 'Exploration'], 0, 'Articulation.', 'medium'],
    ['Three examples of scaffolding from farming, cooking and coaching apply…', ['Cognitive flexibility theory', 'Cognitive load theory', 'ARCS', 'Gagné\'s events'], 0, 'Multiple perspectives on one concept.', 'medium'],
    ['A group discusses not only the solution but how well it worked together. Which feature?', ['Group interaction processing', 'Face-to-face interaction only', 'Modelling', 'Skimming'], 0, 'Reflecting on the group\'s own process.', 'medium'],
    ['A learner plays a manager negotiating with distributors until the conflict is resolved. This is a…', ['Goal-based scenario', 'KWL chart', 'Advance organiser', 'Lecture'], 0, 'Schank\'s goal-based scenario.', 'medium'],
    ['Why does the book say articulation and reflection matter in apprenticeship?', ['Without them learners copy without knowing why it works', 'They replace practice', 'They are only for experts', 'They shorten the course'], 0, 'They turn copying into understanding.', 'hard'],
    ['Four learners share a task but one does everything. Which two features are missing for true collaboration?', ['Beneficial interdependence and individual responsibility', 'Face-to-face talk and a bigger table', 'A goal and a lecture', 'A test and a timer'], 0, 'These two separate collaboration from group work.', 'hard'],
  ]
);
