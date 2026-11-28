/**
 * The AIQ Scale (AIQ_NEXT_LEVEL_PLAN.md §1.1): a name for every score.
 * Same table as backend/src/aiq/engine.ts `AIQ_BANDS`; change both together.
 */
export interface AiqBand {
  id: 'explorer' | 'builder' | 'thinker' | 'pioneer' | 'visionary';
  name: string;
  min: number;
  max: number;
  line: string;
  color: string;
}

export const AIQ_BANDS: AiqBand[] = [
  { id: 'explorer', name: 'AI Explorer', min: 0, max: 79, line: 'You have started the journey', color: '#6FA8FF' },
  { id: 'builder', name: 'AI Builder', min: 80, max: 119, line: 'You know how AI works', color: '#3CC8B4' },
  { id: 'thinker', name: 'AI Thinker', min: 120, max: 159, line: 'You use AI with judgement', color: '#B69CFF' },
  { id: 'pioneer', name: 'AI Pioneer', min: 160, max: 191, line: 'You are ahead of most of India', color: '#F84109' },
  { id: 'visionary', name: 'AI Visionary', min: 192, max: 200, line: 'Near perfect', color: '#F2C14E' },
];

export function bandOf(score: number): AiqBand {
  const s = Number.isFinite(score) ? score : 0;
  let band = AIQ_BANDS[0];
  for (const b of AIQ_BANDS) if (s >= b.min) band = b;
  return band;
}

export const bandById = (id: string | null | undefined): AiqBand | null => AIQ_BANDS.find((b) => b.id === id) || null;
