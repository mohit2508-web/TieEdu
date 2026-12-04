import { sha256 } from '../lib/crypto';

/**
 * What a candidate reads and accepts before an L2 exam turns the camera,
 * microphone and screen sharing on (TIEEDU_EXAM_PORTAL_PLAN.md §7.6, DPDP Act
 * 2023: purpose, what is collected, who sees it, how long it is kept).
 */
export const PROCTOR_CONSENT_VERSION = 'l2-2026-12';

export const PROCTOR_CONSENT_TEXT = `This exam is proctored. Before it starts, please read what that means.

What is collected
• Your camera: a small picture every 20 seconds or so, plus a photo of your ID card, a selfie and a short scan of your room before you start.
• Your screen: you share your entire screen; a picture of it is taken every 30 seconds or so.
• Your microphone: it is only checked for loud talking. Sound is NOT recorded or uploaded.
• If the exam asks for it, your phone as a side camera, taking a picture every 20 seconds or so.
• Events such as leaving the exam window, no face or more than one face in view, or a phone in view. These are detected on your own device; the video itself is never streamed or uploaded.

Why
Only to make sure the exam is fair: that you take it yourself, without help.

Who sees it
The TiEEdu Exam proctoring and review team, and the organisation running this exam if your attempt is reviewed. A computer never decides on its own that you cheated: every flag is checked by a person, and you can appeal a decision.

How long
Pictures are deleted 90 days after the exam (or 30 days after an appeal is closed, if later). Your scores are kept for 3 years.

Your choice
You can say no. Without these, this exam cannot be taken; contact the organisation if you need another arrangement.`;

export const PROCTOR_CONSENT_HASH = sha256(PROCTOR_CONSENT_TEXT);
