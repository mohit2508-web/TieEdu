export interface PublicContest {
  slug: string; title: string; tagline: string; description: string; rules: string; format: 'quiz' | 'coding'; teamSize: number; level: string;
  registrationOpensAt: string; registrationClosesAt: string; startsAt: string; freezeMinutes: number; winners: number; meritPercent: number;
  sponsors: { name: string; url: string | null }[]; practice: boolean; phase: 'upcoming' | 'registration' | 'live' | 'ended' | 'final'; entries: number; endsAt?: string | null;
}
export const PHASE_TEXT: Record<PublicContest['phase'], string> = { upcoming: 'Registration opens soon', registration: 'Registration open', live: 'Live now', ended: 'Ended: results being checked', final: 'Final results out' };
export const PHASE_CLS: Record<PublicContest['phase'], string> = {
  upcoming: 'bg-sand text-ink-soft ring-1 ring-inset ring-rule',
  registration: 'bg-teal-soft text-teal ring-1 ring-inset ring-teal/15',
  live: 'bg-danger-soft text-danger ring-1 ring-inset ring-danger/20',
  ended: 'bg-signal-soft text-signal-deep ring-1 ring-inset ring-signal/25',
  final: 'bg-ok-soft text-ok ring-1 ring-inset ring-ok/15',
};
