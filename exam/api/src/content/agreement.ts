import { sha256 } from '../lib/crypto';

/**
 * The platform agreement an organisation's owner accepts before running
 * drives (TIEEDU_EXAM_PORTAL_PLAN.md §4.2). PILOT DRAFT: plan §14 item 13
 * says a lawyer reviews it before general launch. A new version is a new
 * constant; acceptances are stored with the exact text hash.
 */
export const AGREEMENT_VERSION = 'pilot-2026-12';

export const AGREEMENT_TEXT = `TiEEdu Exam platform agreement (pilot version ${AGREEMENT_VERSION})

1. Who we are. TiEEdu Exam is run by TiEEdu. Your organisation uses it to run assessments and hiring drives for candidates.

2. Honest hiring. You will not charge candidates any fee to register for or sit a hiring test. You will describe roles, pay and locations truthfully on your page and in drives.

3. Candidates' data. Candidates' personal data is shared with you only for the drives they register for, and only to run your hiring. You will not sell it, pass it to anyone else, or use it for unrelated marketing. Colleges see only totals for their students unless a student agrees to share more.

4. Confidential questions. Your own questions are stored encrypted and seen only by your people and by TiEEdu staff you approve for a limited time. TiEEdu library questions stay confidential to TiEEdu; you get results, not the questions.

5. Fair process. Proctoring flags are reviewed by people before any decision. If you reject a candidate for misconduct, you rely on the evidence TiEEdu Exam provides, and the candidate may appeal.

6. Records. Every action in the platform is recorded in an audit log that neither side can change.

7. Retention. Proctoring media is kept for 90 days (or until appeals close), scores for 3 years, unless the law requires otherwise.

8. Suspension. TiEEdu may suspend an organisation that breaks this agreement, for example a job scam or a fee charged to candidates.

This pilot version will be replaced by a reviewed version before general launch; you will be asked to accept the new version.`;

export const AGREEMENT_HASH = sha256(AGREEMENT_TEXT);
