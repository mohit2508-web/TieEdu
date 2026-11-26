/**
 * The agent kit with its server-only parts loaded: hidden L2 cases, hidden
 * gold labels and reference agents (kit/server). Backend code that grades L2
 * or uses oracles imports from here, never from ./kit directly.
 */
import './kit/server';

export * from './kit';
export { reviewGold } from './kit/server';
