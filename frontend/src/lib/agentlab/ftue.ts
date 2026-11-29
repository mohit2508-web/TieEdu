/**
 * The first five minutes (AGENTIC_PLAYGROUND_PLAN.md §21.3), on this device.
 * Every storage access is wrapped: storage can be off, full or private.
 */

import { isLabBand, type LabBand } from '@/lib/agentkit';

const FTUE_KEY = 'tieedu.al.ftue';
const BAND_KEY = 'tieedu.al.band';

export function isFtueDone() {
  try {
    return localStorage.getItem(FTUE_KEY) === 'done';
  } catch {
    // No storage: never trap a learner in the welcome loop.
    return true;
  }
}
export function markFtueDone() {
  try {
    localStorage.setItem(FTUE_KEY, 'done');
  } catch {
    /* storage off */
  }
}
export function saveLocalBand(b: LabBand) {
  try {
    localStorage.setItem(BAND_KEY, b);
  } catch {
    /* storage off */
  }
}
export function readLocalBand(): LabBand | null {
  try {
    const v = localStorage.getItem(BAND_KEY);
    return isLabBand(v) ? v : null;
  } catch {
    return null;
  }
}

/** Where a learner starts: the youngest at the very first mission, older ones skip the basics. */
export function firstMissionFor(b: LabBand) {
  if (b === 'pro') return '/studio';
  const id = b === 'explorer' ? 'home-hello' : b === 'builder' ? 'home-feed-bruno' : 'home-door';
  return `/playground/m/${id}?first=1`;
}
