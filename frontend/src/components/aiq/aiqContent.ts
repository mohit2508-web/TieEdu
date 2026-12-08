/**
 * AIQ India 2027: editable page content (AIQ_NEXT_LEVEL_PLAN.md §1.2, §1.5).
 * Everything here is safe to change without touching the pages.
 */

/** YouTube video id of the 30-second teaser. Empty hides the "Watch the teaser" button. */
export const AIQ_TEASER_YOUTUBE_ID = '';

/** YouTube video id of the 1 January live stream, shown in the test-day lobby. Empty hides the player. */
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

/**
 * The five AIQ challenges. The syllabus topics, named as challenges. They are parts of the one
 * 25-question paper, not separate rounds. Ids match the question bank's topic ids.
 */
export interface AiqChallenge { id: string; name: string; short: string; topic: string; tagline: string; tint: string; ink: string }
export const AIQ_CHALLENGES: AiqChallenge[] = [
  { id: 'basics', name: 'AI Genius Challenge', short: 'AI Genius', topic: 'AI Basics', tagline: 'How AI thinks, learns and creates.', tint: '#E8F0FB', ink: '#2950DA' },
  { id: 'daily_life', name: 'AI Around You Challenge', short: 'AI Around You', topic: 'AI in Daily Life and in India', tagline: 'Spot the AI in everyday India.', tint: '#E4F1F2', ink: '#0F5E66' },
  { id: 'prompting', name: 'Prompt Master Challenge', short: 'Prompt Master', topic: 'Using AI Tools', tagline: 'Ask better. Check smarter.', tint: '#F2FAEE', ink: '#2E6B12' },
  { id: 'ethics', name: 'AI Ethics Guardian Challenge', short: 'AI Ethics Guardian', topic: 'AI Safety and Ethics', tagline: 'Know when AI gets it wrong, and why it matters.', tint: '#FFF4E5', ink: '#9A4A00' },
  { id: 'news', name: 'AI News Navigator Challenge', short: 'AI News Navigator', topic: 'AI in the News', tagline: 'Keep up with AI in India and the world.', tint: '#F6EDFF', ink: '#6B2FD0' },
];
