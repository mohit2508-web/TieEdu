/**
 * AIQ India 2027: editable page content (AIQ_NEXT_LEVEL_PLAN.md §1.2, §1.5).
 * Everything here is safe to change without touching the pages.
 */

/** YouTube video id of the 30-second teaser. Empty hides the "Watch the teaser" button. */
export const AIQ_TEASER_YOUTUBE_ID = '';

/** YouTube video id of the 1 January live stream, shown in the test-day lobby. Empty hides the player. */
export const AIQ_LIVE_YOUTUBE_ID = '';

export interface SampleQuestion {
  track: 'Junior · Class 8–10' | 'Senior · Class 11–12' | 'College · UG / PG';
  text: string;
  /** Keep all four about the same length, so the longest one is never a giveaway. */
  options: string[];
  answer: number;
  /** The tempting wrong option (index). Shown as "the trap" after answering. */
  trap: number;
  /** What AIQ Bot picks (index). Make it the trap on most questions so students can beat it. */
  bot: number;
  explanation: string;
  /** One line on why the trap fools people. */
  lure: string;
}

/**
 * "Try one now" on the landing page: each play deals one random question per track
 * and shuffles the options, so the answer letter changes every time.
 * Rules: real-life situations, believable wrong options, one deliberate trap, similar option lengths.
 * Never copy questions from the real test bank here; this list is public.
 */
export const AIQ_SAMPLE_QUESTIONS: SampleQuestion[] = [
  {
    track: 'Junior · Class 8–10',
    text: 'A music app plays a song you have never heard, and you love it. How did it most likely choose it?',
    options: [
      'It played the song trending most in India today',
      'It matched you with listeners like you and used their picks',
      'An editor at the company chose it for you this morning',
      'It picked one at random from millions of songs',
    ],
    answer: 1,
    trap: 0,
    bot: 1,
    explanation: 'Recommenders learn from people whose listening looks like yours. A trending list is the same for everyone, so it rarely surprises you this well.',
    lure: 'Trending feels personal, but everyone sees the same list.',
  },
  {
    track: 'Junior · Class 8–10',
    text: 'Which one of these does NOT need AI to work?',
    options: [
      'A washing machine that stops after exactly 45 minutes',
      'A keyboard that guesses the next word you will type',
      'Maps that change your route because of a jam ahead',
      'A video app that decides what to show you next',
    ],
    answer: 0,
    trap: 2,
    bot: 2,
    explanation: 'A fixed timer just follows a rule someone wrote. The other three learn patterns from huge amounts of data, so they need AI.',
    lure: 'Maps feel like plain GPS, but rerouting predicts traffic from millions of phones.',
  },
  {
    track: 'Senior · Class 11–12',
    text: 'A model learns to spot stray dogs from 10,000 photos, all taken in daylight. At night it misses most dogs. What went wrong?',
    options: [
      'The model was too small to learn anything useful',
      'Night photos are too large for the model to read',
      'The camera itself works badly after sunset',
      'Its training photos did not match where it is used',
    ],
    answer: 3,
    trap: 2,
    bot: 3,
    explanation: 'A model only knows what its data showed it. No night photos in training means it never learned what a dog looks like at night.',
    lure: 'Blaming the camera is easy. The real gap is in the training photos.',
  },
  {
    track: 'Senior · Class 11–12',
    text: 'You ask a chatbot for 3 sources for your project. It gives neat links with author names. What do you do first?',
    options: [
      'Open each link and check it says what the bot claims',
      'Keep them. It was trained on the internet, so it knows',
      'Ask the bot “Are you sure?” and trust its answer',
      'Use them if the web addresses look real enough',
    ],
    answer: 0,
    trap: 2,
    bot: 2,
    explanation: 'Chatbots can invent sources that look real. Asking the same bot to check itself proves nothing; only opening the source does.',
    lure: 'A bot checking itself is like marking your own exam.',
  },
  {
    track: 'College · UG / PG',
    text: 'A bank’s AI was never told anyone’s religion or caste, yet it rejects loans far more often in some PIN codes. How?',
    options: [
      'It cannot happen: delete a column and the bias goes',
      'Engineers must have added that data in secret',
      'PIN code stands in for those details, so bias leaks in',
      'The law tells banks to refuse certain PIN codes',
    ],
    answer: 2,
    trap: 0,
    bot: 0,
    explanation: 'Where you live can predict community and income. Removing a column does not remove the pattern; the model finds it again through a proxy like PIN code.',
    lure: 'Deleting a column feels like deleting the bias. Patterns hide in other columns.',
  },
  {
    track: 'College · UG / PG',
    text: 'Only 1 in 100 emails is spam. A new filter is 99% accurate. What can you safely say?',
    options: [
      'It catches 99 of every 100 spam emails',
      'It blocks only 1 in 100 good emails by mistake',
      'It is excellent: 99% is close to perfect',
      'Nothing yet: marking all mail “safe” also gets 99%',
    ],
    answer: 3,
    trap: 2,
    bot: 2,
    explanation: 'When spam is rare, a filter that does nothing is 99% accurate. You need recall (how much spam it catches) and precision (how many good emails it wrongly blocks).',
    lure: '99% sounds near perfect until you notice how rare spam is.',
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
