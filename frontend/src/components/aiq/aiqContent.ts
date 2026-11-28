/**
 * AIQ India 2026: editable page content (AIQ_NEXT_LEVEL_PLAN.md §1.2, §1.5).
 * Everything here is safe to change without touching the pages.
 */

/** YouTube video id of the 30-second teaser. Empty hides the "Watch the teaser" button. */
export const AIQ_TEASER_YOUTUBE_ID = '';

/** YouTube video id of the 20 December live stream, shown in the test-day lobby. Empty hides the player. */
export const AIQ_LIVE_YOUTUBE_ID = '';

export interface SampleQuestion {
  track: string;
  text: string;
  options: string[];
  answer: number;
  explanation: string;
}

/**
 * "Try one now" on the landing page: one question per track, no sign-in.
 * Never copy questions from the real test bank here; this list is public.
 */
export const AIQ_SAMPLE_QUESTIONS: SampleQuestion[] = [
  {
    track: 'Junior · Class 8–10',
    text: 'Which of these uses AI?',
    options: ['A calculator adding two numbers', 'Your phone unlocking when it sees your face', 'A light switch', 'A paper map'],
    answer: 1,
    explanation: 'Face unlock uses a model that learned what your face looks like from examples. A calculator only follows fixed rules.',
  },
  {
    track: 'Senior · Class 11–12',
    text: 'A chatbot gives you a fact and quotes a book that does not exist. What is this called?',
    options: ['Overfitting', 'Hallucination', 'Encryption', 'Compiling'],
    answer: 1,
    explanation: 'When an AI states something false as if it were true, it is called a hallucination. Always check important facts.',
  },
  {
    track: 'College · UG / PG',
    text: 'Which prompt will most likely get a useful summary of a long report for your manager?',
    options: [
      'Summarise this.',
      'Make it short.',
      'Summarise this report in 5 bullet points for a busy manager, focusing on costs and risks.',
      'Tell me everything in this report.',
    ],
    answer: 2,
    explanation: 'Good prompts give the format (5 bullets), the reader (a busy manager) and the focus (costs and risks).',
  },
];
