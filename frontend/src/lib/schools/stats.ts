/**
 * Agent Lab numbers for /schools pages, read from the kit at build time.
 * Import only from getStaticProps: Next then leaves the kit out of the
 * browser bundle, so the pages stay light.
 */

import { BADGES, BANDS, FREE_WORLDS, MISSIONS, UNITS } from '@/lib/agentkit';
import { BAND_TEXT } from '@/lib/schools/content';

export interface SchoolStat {
  n: number;
  label: string;
}
export interface LadderStep {
  id: string;
  label: string;
  who: string;
  builds: string;
  skills: string;
}
export interface WorldInfo {
  id: string;
  title: string;
  band: string;
  missions: number;
}

export function schoolStats(): SchoolStat[] {
  return [
    { n: MISSIONS.length, label: 'missions' },
    { n: FREE_WORLDS.length, label: 'worlds' },
    { n: UNITS.length, label: 'ready lesson units' },
    { n: BADGES.length, label: 'badges' },
  ];
}

export function ladder(): LadderStep[] {
  return BANDS.map((b) => ({ id: b.id, label: b.label, who: b.who, ...(BAND_TEXT[b.id] || { builds: '', skills: '' }) }));
}

export function worlds(): WorldInfo[] {
  const label = (band: string) => BANDS.find((b) => b.id === band)?.label || band;
  return FREE_WORLDS.map((w) => ({ id: w.id, title: w.title, band: label(w.band), missions: MISSIONS.filter((m) => m.sandbox === w.id).length }));
}

export function lessonUnits(): { id: string; title: string; grades: string; objectives: string[]; unplugged: string }[] {
  return UNITS.map((u) => ({ id: u.id, title: u.title.en, grades: u.grades, objectives: u.objectives.slice(0, 3), unplugged: u.unplugged.title }));
}
