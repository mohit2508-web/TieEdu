export interface PublicContest {
  slug: string; title: string; tagline: string; description: string; rules: string; format: 'quiz' | 'coding'; teamSize: number; level: string;
  registrationOpensAt: string; registrationClosesAt: string; startsAt: string; freezeMinutes: number; winners: number; meritPercent: number;
  sponsors: { name: string; url: string | null }[]; practice: boolean; phase: 'upcoming' | 'registration' | 'live' | 'ended' | 'final'; entries: number; endsAt?: string | null;
}
export const PHASE_TEXT: Record<PublicContest['phase'], string> = { upcoming: 'Registration opens soon', registration: 'Registration open', live: 'Live now', ended: 'Ended: results being checked', final: 'Final results out' };
export const PHASE_CLS: Record<PublicContest['phase'], string> = { upcoming: 'bg-paper text-ink', registration: 'bg-teal-soft text-teal', live: 'bg-danger-soft text-danger', ended: 'bg-signal-soft text-ink', final: 'bg-ok/10 text-ok' };
