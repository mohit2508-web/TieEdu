// Module 19 — The Scrum framework (book Unit 19, pp. 161-165; based on the Scrum Guide 2020).
import { dtModule } from './helpers';

export const module19 = dtModule(
  19,
  'The Scrum Framework',
  'Scrum\'s three pillars and five values, its three artifacts, three accountabilities and five events — as described in the Scrum Guide 2020.',
  [
    {
      id: 'dt-l19-1',
      title: 'What Scrum is: pillars and values',
      summary: 'Transparency, inspection, adaptation — and commitment, focus, openness, respect, courage.',
      simple:
        'Scrum is a light way for teams to solve hard problems step by step. Everyone can see the work, the team checks it often, and fixes things quickly. The team is committed, focused, open, respectful and brave.',
      minutes: 9,
      learn: ['Define Scrum', 'Explain the three pillars', 'Name the five values'],
      body: `The book's Scrum unit follows the **Scrum Guide 2020**, which defines Scrum as:

> A **lightweight framework** that helps people, teams and organisations **generate value through adaptive solutions for complex problems**.

### Three pillars
| Pillar | Meaning |
|---|---|
| **Transparency** | The process and the work are **visible** to those doing it and those receiving it. |
| **Inspection** | The artifacts and progress toward goals are **inspected frequently** to spot problems. |
| **Adaptation** | If something drifts outside acceptable limits, **adjust it as soon as possible**. |

### Five values
| Value | Meaning |
|---|---|
| **Commitment** | Committed to creating value and achieving the goals. |
| **Focus** | Focused on the work of the sprint and on quality. |
| **Openness** | Open to others' suggestions, and candid in sharing their own. |
| **Respect** | Respect each other. |
| **Courage** | Courage to face difficulties and complexity. |`,
      card: [
        'Scrum: a lightweight framework for adaptive solutions to complex problems.',
        'Pillars: transparency, inspection, adaptation.',
        'Values: commitment, focus, openness, respect, courage.',
      ],
      quiz: [
        [
          'Which is NOT one of Scrum\'s three pillars?',
          ['Documentation', 'Transparency', 'Inspection', 'Adaptation'],
          0,
          'The pillars are transparency, inspection and adaptation.',
        ],
        [
          'Which of these is a Scrum value?',
          ['Courage', 'Speed', 'Hierarchy', 'Profit'],
          0,
          'Commitment, focus, openness, respect, courage.',
        ],
      ],
    },
    {
      id: 'dt-l19-2',
      title: 'Artifacts and accountabilities',
      summary: 'Product backlog, sprint backlog, increment and Definition of Done; product owner, Scrum Master, developers.',
      simple:
        'Scrum keeps three lists: everything the product needs, what we do this sprint, and the finished working pieces. A piece only counts as done if it meets the agreed quality rules. Three roles share the work: the product owner, the Scrum Master and the developers.',
      minutes: 11,
      learn: ['Describe the three Scrum artifacts and the Definition of Done', 'Describe the three Scrum accountabilities'],
      body: `### Artifacts
**Product backlog** — an emergent, **ordered list of what is needed** to improve the product; the **single source of work** for the team. It contains **user stories**, where users express what they want, so developers understand the required features.

**Sprint backlog** — the **sprint goal (why)**, the selected backlog items **(what)**, and an actionable plan to deliver the increment **(how)**. It is the developers' own, highly visible, real-time plan, detailed enough to inspect progress in the daily scrum.

**Increment** — a **concrete step toward the product goal**. Each increment adds to all previous ones and is thoroughly verified so they all work together. Several increments can be made in one sprint; together they are presented at the sprint review.

**Definition of Done** — a formal description of the **quality an increment must meet**. The moment a backlog item meets it, an increment is born. Work that does not meet it **cannot be released or shown** at the sprint review; it goes **back to the product backlog**.

### Accountabilities
| Role | Accountable for |
|---|---|
| **Product Owner** | **Maximising the value** of the product; managing the product backlog — developing and communicating the **product goal**, creating and **ordering** backlog items, keeping the backlog transparent and understood. |
| **Scrum Master** | For developers: coaching **self-management** and cross-functionality, focusing on high-value increments that meet the Definition of Done, **removing impediments**, keeping events productive and **within their timebox**. For the product owner: techniques for defining the product goal and managing the backlog, clear backlog items, empirical planning, and stakeholder collaboration. |
| **Developers** | Creating the **sprint backlog**, building quality by following the **Definition of Done**, **adapting their plan daily** toward the sprint goal, and holding each other accountable as professionals. |`,
      tryIt: {
        title: 'Write a Definition of Done',
        prompt: 'For a simple product — a one-page community notice board website — write five checks every piece of work must pass before it counts as "done".',
      },
      card: [
        'Product backlog: ordered list of what the product needs (user stories).',
        'Sprint backlog: why (goal), what (items), how (plan).',
        'Increment: a verified, working step; must meet the Definition of Done.',
        'Product Owner: value and backlog. Scrum Master: coaching and impediments. Developers: plan, quality, daily adaptation.',
      ],
      quiz: [
        [
          'What happens to a backlog item that does not meet the Definition of Done?',
          ['It returns to the product backlog', 'It is released anyway', 'It is shown at the review', 'It is deleted'],
          0,
          'It cannot be released or presented.',
        ],
        [
          'Who orders the product backlog?',
          ['The Product Owner', 'The Scrum Master', 'The customers', 'The CEO'],
          0,
          'Ordering backlog items is the Product Owner\'s accountability.',
        ],
        [
          'Who is accountable for removing impediments to the team\'s progress?',
          ['The Scrum Master', 'The Product Owner', 'Stakeholders', 'Nobody'],
          0,
          'The Scrum Master causes impediments to be removed.',
        ],
      ],
    },
    {
      id: 'dt-l19-3',
      title: 'The Scrum events',
      summary: 'Sprint, sprint planning, daily scrum, sprint review and sprint retrospective.',
      simple:
        'Work happens in short sprints. Each sprint starts with planning (why, what, how), has a 15-minute check-in every day, ends by showing the work to stakeholders, and then the team talks about how to get better.',
      minutes: 10,
      learn: ['Describe each Scrum event and its purpose', 'Answer the three sprint-planning questions'],
      body: `A Scrum project is divided into **sprints** — short units of work that contain all the other events.

### Sprint planning — three questions
1. **Why is this sprint valuable?** The product owner proposes how the product can gain value now.
2. **What can be done this sprint?** Developers, with the product owner, select backlog items.
3. **How will the chosen work get done?** Developers plan the work to create an increment that meets the Definition of Done.

The whole Scrum team creates the plan; others may be invited for advice.

### Daily scrum
- A **15-minute** event for developers, **same time and place every working day**.
- Purpose: **inspect progress toward the sprint goal** and adapt the sprint backlog.
- It improves communication, surfaces impediments, speeds decisions, builds focus and self-management.

### Sprint review
The team presents its results to **key stakeholders**; progress toward the product goal is discussed, and future **adaptations** are decided.

### Sprint retrospective
The team plans ways to **increase quality and effectiveness**: what went well, what problems arose and how they were (or were not) solved, and the most helpful changes — which may go straight into the next sprint backlog.`,
      diagram: {
        title: 'A sprint',
        mermaid: `flowchart LR
  PB[Product backlog] --> SP[Sprint planning<br/>why / what / how]
  SP --> DS[Daily scrum<br/>15 min, every day]
  DS --> INC[Increment<br/>meets Definition of Done]
  INC --> SR[Sprint review<br/>with stakeholders]
  SR --> RE[Retrospective]
  RE --> SP`,
      },
      card: [
        'Sprint planning answers why, what and how.',
        'Daily scrum: 15 minutes, same time and place, inspect progress.',
        'Sprint review: show results to stakeholders, decide adaptations.',
        'Retrospective: improve quality and effectiveness.',
      ],
      quiz: [
        [
          'How long is the daily scrum?',
          ['15 minutes', '1 hour', 'Half a day', '5 minutes'],
          0,
          'It is a 15-minute event.',
        ],
        [
          'Which event inspects the outcome of the sprint with key stakeholders?',
          ['Sprint review', 'Daily scrum', 'Retrospective', 'Backlog refinement'],
          0,
          'The sprint review presents results to stakeholders.',
        ],
        [
          'The question "Why is this sprint valuable?" belongs to…',
          ['Sprint planning', 'The retrospective', 'The daily scrum', 'The review'],
          0,
          'It is the first sprint-planning question.',
        ],
      ],
    },
  ],
  [
    ['Scrum is described as…', ['A lightweight framework for complex problems', 'A heavy documentation process', 'A sales technique', 'A pricing model'], 0, 'Scrum Guide 2020 definition.', 'easy'],
    ['Inspection in Scrum means…', ['Checking artifacts and progress frequently', 'Auditing finances yearly', 'Inspecting employees\' desks', 'Testing only at the end'], 0, 'Frequent inspection to detect variances.', 'easy'],
    ['Which value means being receptive to others and candid about one\'s views?', ['Openness', 'Focus', 'Commitment', 'Courage'], 0, 'Openness.', 'easy'],
    ['User stories are part of the…', ['Product backlog', 'Sprint review', 'Definition of Done', 'Retrospective'], 0, 'The product backlog contains user stories.', 'medium'],
    ['The sprint backlog contains the sprint goal, selected items and…', ['A plan for delivering the increment', 'The company budget', 'The marketing plan', 'Employee reviews'], 0, 'Why, what and how.', 'medium'],
    ['An increment must be…', ['Verified and working with all previous increments', 'A rough idea', 'A document only', 'Untested'], 0, 'Additive and thoroughly verified.', 'medium'],
    ['Who is accountable for maximising the value of the product?', ['Product Owner', 'Scrum Master', 'Developers', 'Stakeholders'], 0, 'The Product Owner.', 'easy'],
    ['Developers adapt their plan…', ['Every day toward the sprint goal', 'Once a year', 'Never', 'Only after release'], 0, 'Daily adaptation.', 'medium'],
    ['Improvements found in a retrospective may be…', ['Added to the next sprint backlog', 'Ignored until next year', 'Sent to competitors', 'Hidden'], 0, 'The most impactful improvements are addressed quickly.', 'hard'],
    ['Daily scrums are held at the same time and place to…', ['Reduce complexity', 'Increase meetings', 'Exclude the Product Owner', 'Lengthen sprints'], 0, 'Consistency reduces complexity.', 'hard'],
  ]
);
