// Module 16 — Design Thinking for the psychological empowerment of human resources (book Unit 16, pp. 135-149).
import { dtModule } from './helpers';

export const module16 = dtModule(
  16,
  'Empowering People at Work',
  'Using empathy and root-cause analysis to help employees who feel stuck, unheard or afraid — seven workplace cases.',
  [
    {
      id: 'dt-l16-1',
      title: 'Empathy for employees: the HR design loop',
      summary: 'Design Thinking is for every function — including how people feel at work.',
      simple:
        'Design Thinking is not only for products. HR teams can use it too: listen kindly to a struggling employee, find the real reason behind the problem, and change the work or the team so the person can shine.',
      minutes: 8,
      learn: ['Explain why Design Thinking applies to HR', 'Describe the problem → root cause → intervention → outcome pattern'],
      body: `Design Thinking is **not only for new products**. With **empathy at its core**, it helps any line or staff function — production, marketing, **human resource development**, strategy, crisis management and more.

In this unit, Design Thinking strategists **work with HR managers** to solve employees' problems and bring about **psychological empowerment** — people feeling capable, valued and confident.

Each case follows one pattern:

| Step | Question |
|---|---|
| **Problem** | What does the employee feel or do? |
| **Root cause** | What did empathetic interaction reveal? |
| **Intervention** | What did the strategists and HR change? |
| **Outcome** | How did the employee change? |

Two tools appear again and again: **gentle probing** to uncover the cause, and **positive reinforcement** — appreciating real effort and success.`,
      card: [
        'Design Thinking helps every function, including HR.',
        'Pattern: problem → root cause (through empathy) → intervention → outcome.',
        'Gentle probing finds causes; positive reinforcement rebuilds confidence.',
      ],
      quiz: [
        [
          'In this unit, Design Thinking strategists collaborate mainly with…',
          ['HR managers', 'Advertising agencies', 'Suppliers', 'Investors'],
          0,
          'They work with HR managers to empower employees.',
        ],
        [
          'Appreciating real efforts and successes is called…',
          ['Positive reinforcement', 'Negative feedback', 'Brainstorming', 'Brand repositioning'],
          0,
          'Positive reinforcement through appreciation and acknowledgement.',
        ],
      ],
    },
    {
      id: 'dt-l16-2',
      title: 'Hidden strengths and harmful past experiences',
      summary: 'Four cases: a miserable transport employee, a group-shy pharma employee, a hard-to-understand speaker and a confused problem-solver.',
      simple:
        'People often struggle because nobody noticed their real talents, or because they were hurt by harsh criticism in the past. Find the strength, put them in a kind team, and give them practice step by step.',
      minutes: 12,
      learn: ['Analyse four cases and their interventions'],
      body: `Read each case and notice how the **root cause** was very different from the **visible problem**.`,
      example: {
        title: 'Four cases from the book',
        text: `**1. "I'm not good enough for any job" (transport sector):** The employee felt miserable and frustrated. **Root cause:** he did not know his own competencies — they were **latent**. **Intervention:** gentle probing about past praise revealed he had once been appreciated for a **departmental inspection** that found and solved unexpected problems — showing **critical thinking and problem-solving** strengths. HR gave him tasks needing those skills and **appreciated every small success**. **Outcome:** confidence returned; he became a strong performer.

**2. Good alone, poor in groups (pharmaceutical sector):** **Root cause:** once, in a group, his ideas were rejected and his work **criticised in front of everyone** by a supervisor. **Intervention:** a **supportive peer group** that appreciated his contributions, filled his skill gaps, involved him in brainstorming and **implemented some of his ideas** — then credited him for the result. **Outcome:** he felt **inclusion, equality and belonging**; resistance to group work faded.

**3. Cannot express himself (health care):** His thoughts and feelings were fine; the problem was **encoding** them into organised speech. **Intervention:** **write thoughts and feelings in order, then narrate them to friends**, who appreciate each attempt. Writing time was **gradually reduced** and speaking time increased until he organised everything mentally. **Outcome:** an eloquent communicator.

**4. "I can't solve complex problems" (agricultural sector):** He got confused by chains of problems. **Intervention:** an **imaginary story** in which he is an empathetic friend of a character facing many problems; guided steps — find **cause-effect links**, list the **root causes**, **diverge** to ideas for each cause, then **compare** for the most feasible by cost and effect. **Outcome:** proficiency in solving complex problem nexuses.`,
      },
      tryIt: {
        title: 'Find a hidden strength',
        prompt: 'Ask someone you know: "Tell me about a time you were praised for something at work or school." Write which competency that story shows, and one task where they could use it more.',
      },
      card: [
        'Latent competencies can be found through stories of past praise.',
        'Public criticism can create lasting fear; a supportive peer group heals it.',
        'Write-then-speak, gradually reduced, builds organised communication.',
        'Guided problem-chain analysis builds problem-solving confidence.',
      ],
      quiz: [
        [
          'In the transport-sector case, which strengths were discovered?',
          ['Critical thinking and problem-solving', 'Sales and marketing', 'Painting', 'Accounting'],
          0,
          'His past inspection work showed these competencies.',
        ],
        [
          'Why did the pharma employee perform poorly in groups?',
          ['He had been criticised in front of a group earlier', 'He lacked technical knowledge', 'He disliked his colleagues', 'He was always late'],
          0,
          'Public rejection and criticism created resistance.',
        ],
        [
          'How was the health-care employee helped to communicate?',
          ['Write thoughts in order, narrate them, and gradually reduce writing time', 'Speak in public with no preparation', 'Send only emails', 'Avoid speaking'],
          0,
          'Documentation then narration, with writing time gradually reduced.',
        ],
      ],
    },
    {
      id: 'dt-l16-3',
      title: 'When the system needs to change too',
      summary: 'Unrecognised effort, unfair criticism and fear of planning: the employee and the management both change.',
      simple:
        'Sometimes the person is not the problem — the way they are treated is. Thank people for good work, criticise the work and not the person, listen before judging, and invite quiet people to share ideas without fear.',
      minutes: 10,
      learn: ['Recognise when management behaviour is the root cause', 'Explain the win-win interventions in three cases'],
      body: `In these cases, the strategists worked with **both** the employee **and** the management.`,
      example: {
        title: 'Three cases from the book',
        text: `**1. The withdrawn designer of engagement programmes (retail, mid-level):** He used to design capacity-building and engagement programmes tirelessly, but **never received any appreciation**. With no positive reinforcement, he withdrew. **Intervention:** an **incentive** for his creative contribution, his **name and contribution in the quarterly newsletter**, and issue-based appreciation of results. **Outcome:** higher motivation and morale; creative contributions resumed.

**2. Cannot tolerate criticism (banking, junior):** He felt seniors ignored his views and management was insensitive. **Root cause:** he had been **rebuked without valid reason** many times and never allowed to explain. **Intervention — a win-win:** help him raise his **psychological endurance**; ask seniors to **drop their prejudices**, give **objective rather than subjective** criticism, **listen patiently** to his views and use useful ones; and **appreciate** good performance.

**3. "Planning is not my cup of tea" (retail, junior):** A new boss invited everyone to propose innovative plans; he only felt comfortable following instructions. **Root cause:** **resistance to change** and ignorance of his creative ability — his ideas had often been rejected, and earlier managers never asked for them. **Intervention:** include him in **participatory planning sessions**, give him **situational problems** to solve, involve him in **brainstorming**, and ask management to **avoid criticism**, nurture his thinking and let **all his ideas be voiced**.`,
      },
      tryIt: {
        title: 'Objective vs subjective criticism',
        prompt: 'Rewrite this feedback to be objective: "You are careless and never think before you act." Make it about a specific piece of work, its effect and one way to improve.',
      },
      mistakes: [
        { mistake: 'Treating every performance issue as the employee\'s personal flaw.', fix: 'Check whether recognition, criticism style or past rejection is the real root cause.' },
      ],
      card: [
        'No recognition → withdrawal; incentives and public credit restore motivation.',
        'Unfair, subjective criticism → defensiveness; listen and criticise the work, not the person.',
        'Rejected ideas → fear of planning; participatory sessions and safe brainstorming help.',
        'Good outcomes are win-win: the employee and management both change.',
      ],
      quiz: [
        [
          'Why had the retail employee stopped contributing to engagement programmes?',
          ['He never received any appreciation', 'He was paid too much', 'He changed departments', 'He disliked training'],
          0,
          'Lack of positive reinforcement.',
        ],
        [
          'What kind of criticism did the strategists ask management to use?',
          ['Objective criticism of the work', 'Subjective criticism of the person', 'Public criticism', 'No feedback at all'],
          0,
          'Objective rather than subjective criticism.',
        ],
        [
          'What was one root cause of the junior employee\'s fear of planning?',
          ['His ideas had often been rejected', 'He was not paid', 'He was new to the city', 'He disliked his colleagues'],
          0,
          'Repeated rejection and never being asked for ideas.',
        ],
      ],
    },
  ],
  [
    ['Design Thinking can support which enterprise functions?', ['Any line or staff function, including HR', 'Only product design', 'Only marketing', 'Only finance'], 0, 'It is all-pervasive.', 'easy'],
    ['"Psychological empowerment" here means…', ['Employees feeling capable, valued and confident', 'Higher salaries only', 'Stricter rules', 'Longer hours'], 0, 'It is about inner capability and confidence.', 'easy'],
    ['Latent competencies are…', ['Abilities a person has but is not aware of', 'Skills listed on a CV', 'Mandatory trainings', 'Job titles'], 0, 'Latent = hidden.', 'medium'],
    ['A supportive peer group helped the pharma employee feel…', ['Inclusion, equality and belonging', 'Pressure to leave', 'Bored', 'Ignored'], 0, 'As described in the book.', 'easy'],
    ['The health-care employee\'s problem was in…', ['Encoding thoughts into organised speech', 'Having no thoughts', 'Technical knowledge', 'Attendance'], 0, 'Encoding was the issue.', 'medium'],
    ['The agricultural employee practised problem-solving through…', ['An imaginary story with a character facing many problems', 'A written exam', 'A sales target', 'A holiday'], 0, 'A hypothetical situation with a protagonist.', 'medium'],
    ['Including an employee\'s name in the newsletter is a form of…', ['Positive reinforcement', 'Punishment', 'Brainstorming', 'Brand positioning'], 0, 'Public appreciation.', 'easy'],
    ['In the banking case, the "win-win" required change from…', ['Both the employee and management', 'Only the employee', 'Only customers', 'Only HR software'], 0, 'Both sides changed.', 'hard'],
    ['Resistance to change and unawareness of creativity were root causes for…', ['The employee who avoided planning', 'The transport employee', 'The health-care employee', 'The pharma employee'], 0, 'The retail junior employee.', 'hard'],
    ['What tool reveals root causes in these cases?', ['Empathetic interaction and gentle probing', 'Performance-linked fines', 'Anonymous surveys only', 'Random transfers'], 0, 'Empathy and probing.', 'medium'],
  ]
);
