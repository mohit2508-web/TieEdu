/**
 * APD Academy speakers shown on /aiq. Fill one entry per confirmed speaker
 * (photo: a path under /public or an absolute https URL). Until the list has
 * entries the page shows "Speakers revealed from 30 November".
 */
export interface AiqSpeaker {
  name: string;
  title: string;
  slot: string;
  photo: string;
}

export const AIQ_SPEAKERS: AiqSpeaker[] = [];
