/**
 * APD Academy speakers on /aiq, revealed one slot at a time
 * (AIQ_NEXT_LEVEL_PLAN.md §1.5). Fill `speaker` for a slot once it is
 * confirmed (photo: a path under /public or an absolute https URL). A slot is
 * shown from its `reveal` day (IST) only when it has a speaker. Before that it
 * shows a locked card with the reveal date, and after it, "Coming soon".
 */
export interface AiqSpeaker {
  name: string;
  title: string;
  photo: string;
}

export interface AiqSpeakerSlot {
  slot: string;
  /** IST calendar day the card unlocks, YYYY-MM-DD. */
  reveal: string;
  speaker: AiqSpeaker | null;
}

export const AIQ_SPEAKER_SLOTS: AiqSpeakerSlot[] = [
  { slot: 'Keynote · 10:15 am', reveal: '2026-12-15', speaker: null },
  { slot: 'Masterclass: Prompting like a pro · 12:00 pm', reveal: '2026-12-18', speaker: null },
  { slot: 'Guest quizmaster · Grand Finale', reveal: '2026-12-21', speaker: null },
  { slot: 'Careers in AI panel', reveal: '2026-12-24', speaker: null },
];
