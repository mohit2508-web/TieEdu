// Module 5 — Merrill and Mayer (book Unit 1 O, P, Q, R; pp. 27-36).
import { idModule } from './helpers';

export const module5 = idModule(
  5,
  'Merrill and Mayer',
  'What kind of content you are teaching, how deep the performance goes, the First Principles of Instruction, and Mayer\'s 12 rules for multimedia.',
  [
    {
      id: 'ild-l5-1',
      title: 'Merrill\'s Component Display Theory',
      summary: 'Two axes, content type and performance, plus primary and secondary presentations.',
      simple:
        'Before you teach, ask two questions: what kind of thing is this (a fact, a concept, a procedure or a principle)? And what must learners do with it (remember it, use it, or find something new)? The answers tell you how to teach.',
      minutes: 11,
      learn: [
        'Classify content as fact, concept, procedure or principle',
        'Set the performance level: remember, use or find',
        'Plan primary and secondary presentations',
      ],
      body: `**David Merrill's Component Display Theory (CDT)** sorts instruction on two axes.

**Content axis**
| Type | Meaning |
|---|---|
| **Facts** | Information to be memorised |
| **Concepts** | Features by which things are classified |
| **Procedures** | Step-by-step actions to reach a goal |
| **Principles** | Why and how something happens |

**Performance axis**
| Level | Meaning |
|---|---|
| **Remember** | Recall or recognise the information |
| **Use** | Apply it in practical situations |
| **Find** | Discover new concepts from existing knowledge |

### Two kinds of presentation

- **Primary:** **rules** (the statement), **examples** (concrete instances), **recall** (learners restate the rule), **practice** (learners apply it).
- **Secondary:** **prerequisites**, **objectives**, **help** (scaffolding), **feedback** and **mnemonics**.

The book's example: **Appreciative Inquiry**. *Fact:* there is a tool called Appreciative Inquiry. *Concept:* it has four phases, Discovery, Dream, Design, Deploy. *Procedure:* identify core competencies → envision a goal → plan action → deploy. *Principle:* competency drives performance, and performance drives outcomes.`,
      example: {
        title: 'Primary presentation for Design Thinking',
        text: 'Rules: the six phases of Design Thinking. Example: a success story of Design Thinking solving an organisational problem. Recall by association: "A strategist talks openly with staff to find why they are apathetic towards engagement programmes. Which phase is this?" Practice: learners solve an organisational problem with a Design Thinking strategy.',
      },
      tryIt: {
        title: 'Place it on the grid',
        prompt:
          'Choose three things from a lesson you teach. For each, write its content type (fact, concept, procedure, principle) and the performance level you want (remember, use, find).',
      },
      card: [
        'Content: facts, concepts, procedures, principles.',
        'Performance: remember, use, find.',
        'Primary presentation: rules, examples, recall, practice.',
        'Secondary: prerequisites, objectives, help, feedback, mnemonics.',
      ],
      quiz: [
        [
          '"Discovery, Dream, Design, Deploy" are the four phases of Appreciative Inquiry. In CDT, this is a…',
          ['Concept', 'Fact', 'Procedure', 'Principle'],
          0,
          'The book lists the four phases under Concepts: the features by which it is understood.',
        ],
        [
          'Which performance level means discovering new concepts from existing knowledge?',
          ['Find', 'Remember', 'Use', 'Recall'],
          0,
          'Find is the top level of the performance axis.',
        ],
        [
          'Scaffolding appears in CDT as which secondary presentation?',
          ['Help', 'Mnemonics', 'Objectives', 'Prerequisites'],
          0,
          'Help means guided instruction and handholding.',
        ],
        [
          '"Competency drives performance and performance drives outcomes" is a…',
          ['Principle', 'Fact', 'Concept', 'Procedure'],
          0,
          'Principles explain why and how something happens.',
        ],
      ],
    },
    {
      id: 'ild-l5-2',
      title: 'Merrill\'s four levels of instruction',
      summary: 'From basic presentation to general problem solving, worked on conflict management.',
      simple:
        'Teach a skill in four rising steps: show it, let learners use it on an easy case, then on a hard and tangled case, and finally let them invent new ways to solve brand-new problems.',
      minutes: 7,
      learn: [
        'Name Merrill\'s four levels of instruction',
        'Write a task for each level',
      ],
      body: `Merrill describes four levels of instruction. The book applies them to **conflict management**:

| Level | What the designer does |
|---|---|
| **1. Basic presentation** | Presents "Conflict Management through Negotiation" with an illustrative success story |
| **2. Simple application** | Learners resolve a conflict through negotiation |
| **3. Complex application** | Learners use other techniques (collaboration, accommodation) to solve a highly complex, critical conflict in an organisation |
| **4. General problem solving** | Learners discover new conflict-management strategies for a conundrum with many layers of conflict |

Most courses stop at level 2. Professional courses should reach **level 3 and 4**, because real problems are rarely simple.`,
      diagram: {
        title: 'Four rising levels',
        mermaid: `flowchart LR
  B[Basic presentation] --> S[Simple application] --> C[Complex application] --> G[General problem solving]`,
      },
      tryIt: {
        title: 'Level up one task',
        prompt:
          'Take a practice task you already use (probably level 2). Rewrite it as a level 3 task and a level 4 task.',
      },
      card: [
        'Basic presentation → simple application → complex application → general problem solving.',
        'Real-world skill needs levels 3 and 4.',
      ],
      quiz: [
        [
          'Learners invent new strategies for a conflict with many layers. Which level?',
          ['General problem solving', 'Basic presentation', 'Simple application', 'Recall'],
          0,
          'Discovering new strategies for multi-layered problems is level 4.',
        ],
        [
          'Resolving one straightforward conflict through negotiation is…',
          ['Simple application', 'Complex application', 'General problem solving', 'Basic presentation'],
          0,
          'A single, straightforward use of the technique is level 2.',
        ],
      ],
    },
    {
      id: 'ild-l5-3',
      title: 'Merrill\'s First Principles of Instruction',
      summary: 'Problem-centred, activation, demonstration, application, integration.',
      simple:
        'People learn best when they work on real problems, start from what they already know, see the new skill shown, use it themselves, and fit it into their own life and thinking.',
      minutes: 9,
      learn: [
        'State the five First Principles',
        'Check a lesson against them',
        'Plan a lesson that meets all five',
      ],
      body: `Merrill reviewed many instructional theories and found **five principles** they all share. Learning is effective when:

1. **Problem-centred:** learners work on real-world problems.
2. **Activation:** existing knowledge is activated as the foundation for new knowledge.
3. **Demonstration:** new knowledge is demonstrated, not just told.
4. **Application:** learners apply the new knowledge in a practical situation.
5. **Integration:** the new knowledge becomes part of learners' thinking and activity.

### The book's example: socio-economic problems of rural women

- **Problem-centred:** learners are asked to solve the socio-economic problems of some underprivileged rural women.
- **Activation:** the designer activates their cognitive competencies (creative and critical thinking, decision making, problem solving) and socio-emotional ones (communication, empathy, relationship building).
- **Demonstration:** an audio-visual case of Design Thinking in action.
- **Application:** learners apply the Design Thinking strategy in the field.
- **Integration:** the principles become part of how learners think; they realise that before solving someone's problem you must empathise with their needs.

> A quick audit: if your lesson has no **real problem** and no **application**, it is a lecture, however good the slides are.`,
      tryIt: {
        title: 'Five-principle audit',
        prompt:
          'Score one of your lessons 0, 1 or 2 on each of the five principles. Which principle scored lowest? Write one change for it.',
      },
      card: [
        'Problem-centred, activation, demonstration, application, integration.',
        'No real problem and no application means it is still a lecture.',
      ],
      quiz: [
        [
          'Showing an audio-visual case of Design Thinking in action meets which principle?',
          ['Demonstration', 'Activation', 'Integration', 'Problem-centred'],
          0,
          'Demonstrating new knowledge is the third principle.',
        ],
        [
          'Learners realise you must empathise before solving someone\'s problem, and act that way. Which principle?',
          ['Integration', 'Demonstration', 'Activation', 'Application'],
          0,
          'Integration means the new knowledge is embedded in learners\' thinking and activity.',
        ],
        [
          'Which principle is about starting from what learners already know?',
          ['Activation', 'Application', 'Demonstration', 'Integration'],
          0,
          'Activation uses existing knowledge as the foundation.',
        ],
      ],
    },
    {
      id: 'ild-l5-4',
      title: 'Mayer\'s multimedia principles 1–6',
      summary: 'Multimedia, coherence, signalling, redundancy, spatial and temporal contiguity.',
      simple:
        'Use words and pictures together, cut what is not needed, highlight what matters, don\'t show the same words twice, keep text next to the picture it explains, and speak at the same moment the animation shows it.',
      minutes: 11,
      learn: [
        'Apply the first six of Mayer\'s principles to a slide or video',
        'Spot a slide that breaks the redundancy principle',
      ],
      body: `**Richard Mayer's principles** are the most practical rules for anyone making slides, videos or e-learning. The book presents twelve; here are the first six.

| # | Principle | Rule for the e-content developer |
|---|---|---|
| 1 | **Multimedia** | People learn better from words **and** pictures than from words alone. Blend text and images; use visuals for key points |
| 2 | **Coherence** | Words and visuals must belong together. Drop anything off-topic; avoid background music |
| 3 | **Signalling** | Add cues that point to what matters: arrows, callouts, highlights, bold text |
| 4 | **Redundancy** | Don't present the same information in several formats at once. With narration, use graphics, not the same text on screen |
| 5 | **Spatial contiguity** | Put text right next to the graphic it explains; put feedback next to its question; keep directions on the same screen |
| 6 | **Temporal contiguity** | Present narration **at the same time** as the matching animation, not before or after |

### A quick before and after

*Before:* a slide titled "Photosynthesis", six bullet points, a stock photo of a forest, music, and the presenter reading the bullets.
*After:* a labelled diagram of a leaf with arrows (signalling), labels on the diagram (spatial contiguity), the presenter explaining each arrow as it appears (temporal contiguity), no bullets, no music (coherence, redundancy).`,
      tryIt: {
        title: 'Fix one slide',
        prompt:
          'Take one of your slides. Apply at least three of the six principles and write which ones you used.',
      },
      mistakes: [
        { mistake: 'Reading on-screen bullet points aloud.', fix: 'Redundancy: show a graphic and speak the words.' },
        { mistake: 'Putting the legend far from the chart.', fix: 'Spatial contiguity: label the chart directly.' },
      ],
      card: [
        'Words + pictures, nothing extra, highlight the key point.',
        'Don\'t duplicate text and narration.',
        'Text next to its picture; narration in time with the animation.',
      ],
      quiz: [
        [
          'Adding arrows and bold text to point at the key idea applies…',
          ['Signalling', 'Redundancy', 'Temporal contiguity', 'Voice'],
          0,
          'Signalling adds cues that draw attention to vital information.',
        ],
        [
          'Feedback shown right next to the question it relates to applies…',
          ['Spatial contiguity', 'Coherence', 'Multimedia', 'Segmenting'],
          0,
          'Spatial contiguity keeps related text and visuals together on screen.',
        ],
        [
          'The book\'s coherence principle advises developers to avoid…',
          ['Background music', 'Diagrams', 'Narration', 'Feedback'],
          0,
          'Coherence: include only what supports the learning agenda; avoid background music.',
        ],
        [
          'Showing a full paragraph on screen while narrating the same paragraph breaks…',
          ['Redundancy', 'Signalling', 'Spatial contiguity', 'Multimedia'],
          0,
          'The same information in two formats at once is redundant.',
        ],
      ],
    },
    {
      id: 'ild-l5-5',
      title: 'Mayer\'s multimedia principles 7–12',
      summary: 'Segmenting, pre-training, modality, voice, personalisation and image.',
      simple:
        'Break content into short pieces learners can control, teach the key words first, explain with voice rather than lots of text, use a real human voice, talk to the learner as "you", and show the speaker\'s face only at the start.',
      minutes: 10,
      learn: [
        'Apply principles 7 to 12 to a video lesson',
        'Write narration in a conversational, "you"-focused voice',
      ],
      body: `| # | Principle | Rule for the e-content developer |
|---|---|---|
| 7 | **Segmenting** | Break content into coherent chunks; let learners control the pace |
| 8 | **Pre-training** | Teach basic terms first: an introductory module and a glossary of jargon. Start with guided response, then more complex tasks |
| 9 | **Modality** | Visuals with **spoken** words beat visuals with on-screen text. Use text only to list steps or give directions |
| 10 | **Voice** | A real presenter's voice beats a mechanical voiceover. Use a good microphone and audio editing |
| 11 | **Personalisation** | Speak conversationally and focus on the learner ("you"), suited to their background |
| 12 | **Image** | A talking head is useful at the start to build connection and credibility; after that, meaningful visuals teach better |

### Putting all twelve together

A 6-minute video for first-year students:
- **Pre-training:** a 40-second glossary of three key terms.
- **Segmenting:** three 2-minute chapters with a "next" button.
- **Modality, voice, personalisation:** a real teacher's voice saying "you'll notice that…" over diagrams.
- **Image:** the teacher's face for 15 seconds at the start, then only visuals.

> **Evidence note.** Mayer's principles come from many controlled experiments, and they hold up well, especially for beginners. Experts sometimes need less support (the "expertise reversal" effect), so you can relax some rules for advanced learners.`,
      tryIt: {
        title: 'Script ten seconds',
        prompt:
          'Write the first ten seconds of narration for a lesson video in a personal, conversational voice that uses "you" at least twice.',
      },
      card: [
        'Segment content and let learners control pace.',
        'Pre-teach key terms.',
        'Narrate over visuals; use a real, warm voice.',
        'Talking head at the start only; then meaningful visuals.',
      ],
      quiz: [
        [
          'An introductory module and a glossary before the main programme apply…',
          ['Pre-training', 'Image', 'Redundancy', 'Voice'],
          0,
          'Pre-training teaches basic knowledge first.',
        ],
        [
          'Which principle says people learn better from visuals with spoken words than with on-screen text?',
          ['Modality', 'Segmenting', 'Coherence', 'Signalling'],
          0,
          'The modality principle favours narration with visuals.',
        ],
        [
          'According to the image principle, when is a talking-head video most useful?',
          ['At the start, to build connection and credibility', 'Throughout every minute', 'Never', 'Only in the final test'],
          0,
          'After the opening, relevant visuals teach better than the speaker\'s face.',
        ],
        [
          '"You\'ll notice that the curve flattens here" is an example of…',
          ['Personalisation', 'Segmenting', 'Spatial contiguity', 'Pre-training'],
          0,
          'Conversational narration focused on "you" is personalisation.',
        ],
      ],
    },
  ],
  [
    ['In Component Display Theory, "procedures" are…', ['Step-by-step actions to reach a goal', 'Facts to memorise', 'Reasons why things happen', 'Feelings of learners'], 0, 'Procedures are step-by-step activities.', 'easy'],
    ['Merrill\'s four levels start with basic presentation and end with…', ['General problem solving', 'Simple recall', 'Final exam', 'Feedback'], 0, 'Level 4 is general problem solving.', 'easy'],
    ['Which is one of Merrill\'s First Principles?', ['Activation', 'Redundancy', 'Skimming', 'Segmenting'], 0, 'Problem-centred, activation, demonstration, application, integration.', 'easy'],
    ['Mayer\'s multimedia principle says people learn better from…', ['Words and pictures together', 'Words alone', 'Pictures alone', 'Background music'], 0, 'Combine words and pictures.', 'easy'],
    ['Breaking a 20-minute video into short chapters with a "next" button applies…', ['Segmenting', 'Signalling', 'Image', 'Coherence'], 0, 'Segmenting lets learners control the pace.', 'medium'],
    ['Narration that plays at the same time as the matching animation applies…', ['Temporal contiguity', 'Spatial contiguity', 'Pre-training', 'Modality'], 0, 'Simultaneous presentation is temporal contiguity.', 'medium'],
    ['Learners use collaboration and accommodation to solve a highly complex conflict. Merrill level?', ['Complex application', 'Simple application', 'Basic presentation', 'General problem solving'], 0, 'Using other techniques on a complex case is level 3.', 'medium'],
    ['In CDT\'s primary presentation, learners restating the rule is…', ['Recall', 'Practice', 'Example', 'Prerequisite'], 0, 'Recall: learners recall the rule that was presented.', 'medium'],
    ['A lesson has great slides but no real problem and no application. By the First Principles it is…', ['Still a lecture', 'Fully problem-centred', 'Complete', 'Integrated'], 0, 'Without a problem and application, it is a lecture.', 'hard'],
    ['Why might an expert need fewer of Mayer\'s supports than a beginner?', ['The expertise reversal effect', 'Experts cannot see pictures', 'Mayer\'s rules are false', 'Experts dislike audio'], 0, 'Support that helps beginners can be redundant for experts.', 'hard'],
  ]
);
