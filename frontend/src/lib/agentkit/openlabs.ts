// GENERATED from shared/agent-kit/src by scripts/sync-agent-kit.mjs. Do not edit here.
/**
 * Open labs (plan §17, phase B part 2): a Pro agent of your own, with no
 * brief to follow and no tests. Each one has its own id,
 *   open-<world>-<suffix>   e.g. open-blank-x7k2p9, open-knowledge-a1b2c3
 * so a learner can keep many, and every Studio feature (projects, versions,
 * flow, code export, custom tools, files) works on it like on a lab.
 */

import type { SandboxDef } from './sandbox';
import type { Lab } from './labkit';
import { starter } from './labkit';
import { blank } from './worlds/blank';
import { knowledge } from './worlds/knowledge';
import { kirana } from './worlds/kirana';
import { tracker } from './worlds/tracker';
import { repo } from './worlds/repo';
import { dataset } from './worlds/dataset';
import { reviews } from './worlds/reviews';
import { tutor } from './worlds/tutor';
import { codebase } from './worlds/codebase';

/** Worlds a Pro agent can start in, the blank one first. */
export const OPEN_WORLDS: Array<{ sandbox: SandboxDef; blurb: string; needsSql?: boolean; files?: 'csv' | 'docs' }> = [
  { sandbox: blank, blurb: 'Start from nothing. Add your own HTTP tools, documents and prompt.' },
  { sandbox: knowledge, blurb: 'A company handbook to search and cite (RAG).', files: 'docs' },
  { sandbox: kirana, blurb: 'Six stores of sales data to query with SQL.', needsSql: true, files: 'csv' },
  { sandbox: dataset, blurb: 'A messy marks register to clean and explore.', needsSql: true, files: 'csv' },
  { sandbox: tracker, blurb: 'An issue tracker to triage bugs in.' },
  { sandbox: repo, blurb: 'Pull requests to review.' },
  { sandbox: reviews, blurb: 'Product reviews to classify.' },
  { sandbox: tutor, blurb: 'A tutor desk for algorithm questions.' },
  { sandbox: codebase, blurb: "A student project to check for code quality." },
];

const OPEN_RE = /^open-([a-z]+)-([a-z0-9]{4,16})$/;
export const isOpenLabId = (id: string) => OPEN_RE.test(id);

export function newOpenLabId(world: string) {
  const r = () => Math.random().toString(36).slice(2);
  return `open-${world}-${(r() + r()).slice(0, 10)}`;
}

/** The lab behind an open id, or undefined. */
export function openLab(id: string, title = 'My agent'): Lab | undefined {
  const m = OPEN_RE.exec(id);
  const w = m && OPEN_WORLDS.find((x) => x.sandbox.id === m[1]);
  if (!w) return undefined;
  const sb = w.sandbox;
  const tools = Object.keys(sb.tools);
  return {
    id,
    sandbox: sb,
    track: 'Own agent',
    title,
    pitch: w.blurb,
    brief: sb.id === 'blank'
      ? `**Your own agent.** There is no brief and no test: build what you need.\n\n- Write the instructions on the Agent tab.\n- Add tools under **Custom tools** (paste an OpenAPI spec or define an HTTP call).\n- Add documents or data in **Files**.\n- Talk to it in **Try it**, look at every step, then export it as Python or TypeScript.`
      : `**Your own agent in ${sb.title}.** There is no brief and no test: use the world's tools and data however you like.\n\n${w.blurb}`,
    tools,
    starter: starter(title, sb.id, tools, sb.id === 'blank' ? 'You are a helpful assistant.' : `You help with ${sb.title}.`),
    cases: () => [],
    hiddenCount: 0,
    maxUsdPerCase: 0.05,
    needsSql: w.needsSql,
    files: w.files,
    oracle: () => {
      throw new Error('Open labs have no scripted reference agent.');
    },
  };
}
