// GENERATED from shared/agent-kit/src by scripts/sync-agent-kit.mjs. Do not edit here.
/**
 * SERVER ONLY entry: import this (for its side effects) before grading L2 or
 * using oracles. It fills in hidden gold labels, then registers every lab's
 * hidden cases and oracle with labkit. scripts/sync-agent-kit.mjs copies this
 * folder to the backend and never to the frontend.
 */

import './gold';
import './labs';

export { reviewGold } from './gold';
