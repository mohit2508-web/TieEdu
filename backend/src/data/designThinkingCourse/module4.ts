// Module 4 — Empathising with the target audience (book Unit 4, pp. 21-25).
import { dtModule } from './helpers';

export const module4 = dtModule(
  4,
  'Empathy: Understanding the People You Serve',
  'Why empathy changes the result, the empathy map and persona, problem-finding interviews, and the Point of View statement.',
  [
    {
      id: 'dt-l4-1',
      title: 'What empathy changes',
      summary: 'Five benefits that appear when the team truly feels for its users.',
      simple:
        'When you truly care about the people you are helping, you build things that are easier and nicer to use, you find the real cause of the problem, your ideas get more creative, and users join in to help.',
      minutes: 8,
      learn: [
        'Explain why empathy separates Design Thinking from traditional problem-solving',
        'List the five benefits of empathy',
      ],
      body: `Empathy is the **key factor** that makes Design Thinking different from traditional problem-solving. It helps the team create **human-centred solutions** that meet people's needs and solve their problems.

### Five benefits of empathy

| Benefit | What happens |
|---|---|
| **Improved experience** | The team builds prototypes and products that are **user-friendly**, so users have a pleasant experience testing or using them. |
| **Deeper root-cause analysis** | The team takes more initiative to **find the main cause** behind each problem and understand it in detail. |
| **Better problem-solving** | The team works harder to make products that **actually work** and remove the users' problems. |
| **Increased creativity** | The team creates **unique, original** prototypes. |
| **Stronger collaboration** | The team makes sure **users take part** in generating ideas and building prototypes. |

> Empathy is not a soft extra. It is the engine that drives every later phase.`,
      tryIt: {
        title: 'Before and after empathy',
        prompt:
          'Recall a product or service that felt like it was made without thinking of people like you (a confusing form, a hard-to-open package). Write which of the five benefits was missing.',
      },
      card: [
        'Empathy is what separates Design Thinking from traditional problem-solving.',
        'Benefits: better experience, deeper root-cause analysis, better problem-solving, more creativity, stronger collaboration.',
        'Empathetic teams involve users in creating ideas and prototypes.',
      ],
      quiz: [
        [
          'Which benefit of empathy means finding the main cause behind each problem?',
          ['Deeper root-cause analysis', 'Improved experience', 'Increased creativity', 'Stronger collaboration'],
          0,
          'Empathetic teams take greater initiative to trace the primary cause.',
        ],
        [
          'Stronger collaboration, as a benefit of empathy, means…',
          ['Users take part in creating ideas and prototypes', 'The team stops meeting users', 'Only experts design the product', 'Competitors are invited to design'],
          0,
          'Empathy leads the team to ensure users participate.',
        ],
      ],
    },
    {
      id: 'dt-l4-2',
      title: 'The empathy map and the persona',
      summary: 'Two tools to see the world through one user\'s eyes.',
      simple:
        'An empathy map asks four questions about a user: what do they say, do, think and feel? A persona is a short profile of one typical user — where they live, their work, their problems and their hopes.',
      minutes: 10,
      learn: [
        'Fill the four quadrants of an empathy map',
        'Build a persona with the fields the book recommends',
        'Explain why "think" and "feel" can differ from "say" and "do"',
      ],
      body: `### The empathy map
An empathy map has four parts. For one user, you ask:

| Says | Thinks |
|---|---|
| What does the user **say** out loud? | What does the user **think** but may not say? |
| **Does** | **Feels** |
| How does the user **act**? | How does the user **feel**? |

The most valuable insights often sit in the gaps — a user may *say* everything is fine but *act* in a way that shows frustration.

### The persona
A persona is a **profile of one individual from the user community** — a realistic person who stands for many users. The book's persona includes:

- **Location**
- **Occupation**
- **Experience**
- **Problems** they face
- **Situational factors** affecting them
- **Short-term expectations**
- **Long-term aspirations**
- **Any initiative they have already taken** to solve their problems

A good persona keeps the whole team designing for a real person, not an imaginary "average customer".`,
      diagram: {
        title: 'Empathy map',
        mermaid: `flowchart TB
  U((User))
  U --- S[Says]
  U --- T[Thinks]
  U --- D[Does]
  U --- F[Feels]`,
      },
      tryIt: {
        title: 'Make a persona',
        prompt:
          'Create a persona for "a retired teacher, 72, learning to use UPI". Fill every field: location, occupation, experience, problems, situational factors, short-term expectations, long-term aspirations, steps already taken. Then fill an empathy map for the same person.',
      },
      mistakes: [
        { mistake: 'Writing only what users say.', fix: 'Also note what they do, think and feel — the differences reveal hidden problems.' },
        { mistake: 'Making a persona from imagination.', fix: 'Base it on real people you listened to and observed.' },
      ],
      card: [
        'Empathy map: says, thinks, does, feels.',
        'Persona: a realistic profile of one typical user.',
        'Persona fields: location, occupation, experience, problems, situational factors, short- and long-term goals, steps already taken.',
        'Gaps between saying and doing reveal hidden problems.',
      ],
      quiz: [
        [
          'Which are the four parts of an empathy map?',
          ['Says, thinks, does, feels', 'Plan, do, check, act', 'Awareness, consideration, decision, loyalty', 'Actor, motive, action, result'],
          0,
          'The empathy map covers what the user says, thinks, does and feels.',
        ],
        [
          'A persona is…',
          ['A profile of one individual representing the user community', 'A list of all customers', 'The company mascot', 'A financial forecast'],
          0,
          'The book defines it as the profile of an individual belonging to the user community.',
        ],
        [
          'Which field is part of the book\'s persona?',
          ['Long-term aspirations', 'Share price', 'Factory output', 'Advertising budget'],
          0,
          'Personas include short-term expectations and long-term aspirations.',
        ],
      ],
    },
    {
      id: 'dt-l4-3',
      title: 'Finding the problem through open interviews',
      summary: 'Nine open questions that uncover a problem, its causes and what makes it worse or better.',
      simple:
        'Talk to users with open questions — not yes/no questions. Ask what the problem is, how it started, how it hurts their health and money, what makes it worse, and what could make it better.',
      minutes: 9,
      learn: [
        'Explain what an unstructured interview is',
        'Use the book\'s nine open-ended questions',
      ],
      body: `Problems are identified and analysed through an **unstructured interview** — a relaxed conversation using **open-ended questions** that let people explain in their own words.

### Nine questions from the book
1. **What** is the problem?
2. **How** did the problem start?
3. **Why** has it gradually got worse?
4. How has it affected the **physical or mental health** of the community?
5. What is its impact on their **socio-economic status** (income, work, standing)?
6. How is this central problem **leading to other problems**?
7. Which situations **make it worse**?
8. Which situations could **stop it from getting worse**?
9. Which situations could **gradually reduce** it?

Questions 7–9 are especially useful: they point straight at where a solution could work.

### After the interviews
All the problems found are **synthesised and summarised** into one **consolidated problem statement** — human-centred, specific, logically justified, and showing the gap between the existing and desired status (as you learned in Module 2). The statement should also show the **nexus of problems**: how one problem, or one bunch of problems, is linked to another.`,
      tryIt: {
        title: 'Run a mini interview',
        prompt:
          'Interview one person about a problem in their daily commute using at least five of the nine questions. Write their answers in their own words, then underline anything that could become a solution starting point (questions 7–9).',
      },
      mistakes: [
        { mistake: 'Asking yes/no questions ("Is the bus late?").', fix: 'Ask open questions ("How does the bus timing affect your day?").' },
        { mistake: 'Suggesting answers during the interview.', fix: 'Let people describe the problem in their own words; listen first.' },
      ],
      card: [
        'Unstructured interviews use open-ended questions.',
        'Ask about the problem, its origin, why it grows, its effect on health and money, and linked problems.',
        'Ask what worsens it, what stops it, and what reduces it.',
        'Synthesise all findings into one consolidated problem statement.',
      ],
      quiz: [
        [
          'What kind of questions does an unstructured interview use?',
          ['Open-ended questions', 'Only yes/no questions', 'Multiple-choice tests', 'No questions at all'],
          0,
          'Unstructured interviews use open-ended questions.',
        ],
        [
          'Asking "Which situations could gradually reduce the problem?" helps the team…',
          ['Find where a solution could work', 'Calculate the product price', 'Choose a brand name', 'Skip the problem statement'],
          0,
          'Questions about what reduces a problem point to solution opportunities.',
        ],
        [
          'Showing how one bunch of problems is linked to another is called the…',
          ['Nexus of problems', 'Persona', 'Brand position', 'Prototype'],
          0,
          'The problem statement should portray the nexus of problems.',
        ],
      ],
    },
    {
      id: 'dt-l4-4',
      title: 'The Point of View (POV) statement',
      summary: 'User + need + insight: the guide that keeps the team focused without choosing a solution too early.',
      simple:
        'A Point of View says three things: who the person is, what they need, and the deeper reason (insight). It does not say how to solve it. It keeps the team focused on the right person and the right problem.',
      minutes: 9,
      learn: [
        'Explain what a POV statement is and why it is unbiased',
        'Write a POV with user, need and insight',
      ],
      body: `The **Point of View (POV)** is the **guide** for Design Thinking practitioners. It:
- states the **core problem** the team must solve,
- keeps the team focused on the **specific users** who are affected, and
- **does not suggest any method** of solving it.

Because a POV favours no particular problem or solution, it stays **unbiased**. That lets the team choose **need-based, customised and flexible** strategies for complex, changing problems.

### The three parts of a POV

| User | Need | Insight |
|---|---|---|
| Who is affected? | What do they need? | What deeper truth explains why? |`,
      example: {
        title: 'An elderly rural patient',
        text: `**User:** An elderly man in a village suffers from high blood pressure and high LDL ("bad") cholesterol, which harms his heart.

**Need:** He needs **locally available, indigenous inputs** to treat his blood pressure.

**Insight:**
- He is too frail to travel to the nearby town for treatment.
- Nobody in the family can take him to the suburban health centre.
- He cannot afford expensive blood-pressure medicines and statins.
- So the only workable option is a **community-based treatment plan** using carefully chosen local herbs.

Notice how the insight changes the direction of the whole project: a city clinic or a costly medicine would never reach him.`,
      },
      tryIt: {
        title: 'Write a POV',
        prompt:
          'Using the persona you built earlier (or a new one), write: User — one sentence. Need — one sentence (a need, not a product). Insight — two or three reasons that explain why the usual solutions do not work for this person.',
        hint: 'If your "need" names a product ("needs an app"), rewrite it as a need ("needs to pay bills without leaving home").',
      },
      mistakes: [
        { mistake: 'Putting a solution in the POV.', fix: 'A POV names user, need and insight — never the method.' },
        { mistake: 'Skipping the insight.', fix: 'The insight explains why ordinary solutions fail; it is what makes the POV useful.' },
      ],
      card: [
        'POV = user + need + insight.',
        'It focuses the team on specific users and the core problem.',
        'It never prescribes a solution, so it stays unbiased.',
        'The insight explains why usual solutions do not fit this user.',
      ],
      quiz: [
        [
          'What are the three parts of a POV statement?',
          ['User, need, insight', 'Price, place, promotion', 'Plan, sprint, review', 'Actor, motive, action'],
          0,
          'The book\'s POV example is structured as user, need and insight.',
        ],
        [
          'Why is a POV statement considered unbiased?',
          ['It does not favour any particular solution or method', 'It is written by users only', 'It contains no problems', 'It is always approved by managers'],
          0,
          'A POV never indicates a method and shows no bias towards a solution.',
        ],
        [
          'In the book\'s example, why was a community-based herbal plan chosen?',
          [
            'The man was frail, had no one to take him to the clinic and could not afford costly medicines',
            'Herbs are always better than medicines',
            'The doctor refused to see him',
            'The village had a large hospital',
          ],
          0,
          'The insight listed his frailty, lack of family support and lack of money.',
        ],
      ],
    },
  ],
  [
    ['What most clearly separates Design Thinking from traditional problem-solving?', ['Empathy', 'Speed', 'Low cost', 'Use of software'], 0, 'Empathy is the key differentiating factor.', 'easy'],
    ['The four quadrants of an empathy map are says, does, thinks and…', ['Feels', 'Buys', 'Sells', 'Owns'], 0, 'Feels is the fourth quadrant.', 'easy'],
    ['A persona represents…', ['One realistic individual from the user community', 'The company\'s CEO', 'An average of all sales', 'A competitor'], 0, 'A persona profiles one individual from the user community.', 'easy'],
    ['"How did the problem emerge?" belongs to which method?', ['Unstructured interview', 'Brand repositioning', 'Scrum sprint', 'Venn diagram'], 0, 'It is one of the open-ended interview questions.', 'medium'],
    ['Which is the correct structure of a POV?', ['User, need, insight', 'Need, price, brand', 'Insight, prototype, launch', 'User, product, profit'], 0, 'User, need, insight.', 'easy'],
    ['A POV statement should NOT include…', ['A method of solving the problem', 'The affected users', 'The core problem', 'The insight'], 0, 'A POV never prescribes a solution.', 'medium'],
    ['Which empathy benefit leads to unique, original prototypes?', ['Increased creativity', 'Improved experience', 'Root-cause analysis', 'Problem-solving'], 0, 'Empathy fuels creative interventions.', 'medium'],
    ['A user says the service is fine but keeps avoiding it. Which empathy-map gap does this show?', ['Between what they say and what they do', 'Between price and cost', 'Between brand and logo', 'Between test and launch'], 0, 'Differences between saying and doing reveal hidden problems.', 'hard'],
    ['In the elderly patient example, the identified need was…', ['Locally available indigenous inputs for treatment', 'A new hospital in the city', 'A health insurance app', 'A fitness tracker'], 0, 'He needed locally available indigenous inputs.', 'medium'],
    ['Which interview question looks at money and social standing?', ['Impact on socio-economic status', 'How the problem emerged', 'What the problem is', 'Which situations make it worse'], 0, 'Socio-economic impact covers income and standing.', 'hard'],
  ]
);
