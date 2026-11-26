/**
 * Agent Playground phase 0: the browser copy of agent-kit runs the missions.
 *
 * The backend suite (backend/scripts/agentkit.test.ts) covers the kit in
 * depth. This one proves the copy the browser bundles compiles under the
 * frontend's settings and gives the same results, including rewind snapshots
 * and step-by-step running the UI will use.
 */
import { AgentRun, LABS, MISSIONS, formatTrace, getSandbox, grade } from '../src/lib/agentkit';
import * as fs from 'fs';
import * as path from 'path';
import { BLOCK_CATEGORIES, contrast } from '../src/lib/agentkit-ui/palette';
import { BLOCK, specToWorkspace } from '../src/lib/agentkit';
import type { BBlock } from '../src/lib/agentkit';
import { slotVariants, typesIn, unlockedTypes } from '../src/lib/playground/toolboxPlan';

let pass = 0;
let fail = 0;
const check = (name: string, ok: boolean, detail = '') => {
  if (ok) pass++;
  else {
    fail++;
    console.error(`✗ ${name}${detail ? `\n${detail}` : ''}`);
  }
};

async function main() {
  for (const m of MISSIONS) {
    const sb = getSandbox(m.sandbox)!;
    for (const seed of m.seeds || [1]) {
      const run = new AgentRun({ spec: m.reference, sandbox: sb, mission: m, seed, keepSnapshots: true });
      let steps = 0;
      // The same loop the workbench runs: a pending question is answered by the
      // mission's grown-up when it has one.
      while (!run.done && steps < 500) {
        if (run.pending && !run.autoAnswer()) break;
        await run.step();
        steps++;
      }
      const g = grade(run, m);
      check(`${m.id} seed ${seed}: 3 stars stepping one at a time`, g.stars === 3, formatTrace(run.trace));
      check(`${m.id} seed ${seed}: one snapshot per trace entry`, run.snapshots.length === run.trace.length && run.snapshots.every((s) => s !== undefined));
    }
  }
  // Every mission's answer (and starter) can be built from that mission's own toolbox.
  for (const m of MISSIONS.filter((x) => x.band === 'explorer')) {
    const sb = getSandbox(m.sandbox)!;
    const open = unlockedTypes(m, sb);
    const variants = slotVariants(m, sb);
    for (const spec of [m.reference, ...(m.starter ? [m.starter] : [])]) {
      const blocks = specToWorkspace(spec, sb).blocks.blocks;
      const missing = [...typesIn(blocks)].filter((t) => !t.startsWith(BLOCK.sense) && t !== BLOCK.tool && t !== BLOCK.text && t !== BLOCK.number && !open.has(t));
      check(`${m.id}: toolbox offers every block type the answer uses`, missing.length === 0, missing.join(', '));
      const walk = (bs: BBlock[], f: (b: BBlock) => void) => bs.forEach((b) => { for (let x: BBlock | undefined = b; x; x = x.next?.block) { f(x); Object.values(x.inputs || {}).forEach((i) => walk([i.block, i.shadow].filter(Boolean) as BBlock[], f)); } });
      walk(blocks, (b) => {
        if (b.type === BLOCK.tool) {
          const tool = String(b.extraState?.tool);
          check(`${m.id}: tool ${tool} is in the toolbox`, m.tools.includes(tool));
          const vp = b.extraState?.valueParams as string[] | undefined;
          if (vp) check(`${m.id}: slot version of ${tool} is in the toolbox`, variants.some((v) => v.tool === tool && JSON.stringify(v.valueParams) === JSON.stringify(vp)));
        }
        if (b.type.startsWith(BLOCK.sense)) check(`${m.id}: sensor ${b.fields?.SENSOR} is in the toolbox`, !m.sensors || m.sensors.includes(String(b.fields?.SENSOR)));
      });
    }
  }

  // Trusted grading: the browser copy holds no hidden cases, answers or reference agents.
  check('the browser copy has no server folder', !fs.existsSync(path.join(process.cwd(), 'src', 'lib', 'agentkit', 'server')));
  for (const l of LABS) {
    check(`${l.id}: no hidden cases in the browser`, l.cases('hidden').length === 0 && l.hiddenCount > 0);
    let threw = false;
    try {
      l.oracle();
    } catch {
      threw = true;
    }
    check(`${l.id}: the reference agent is server-only`, threw);
  }

  for (const [id, c] of Object.entries(BLOCK_CATEGORIES))
    for (const theme of ['light', 'dark'] as const) {
      const ratio = contrast(c[theme].fill, c[theme].text);
      check(`block ${id} (${theme}) text contrast ${ratio.toFixed(2)} ≥ 4.5`, ratio >= 4.5);
    }
  check('the logo orange is not a block colour', !JSON.stringify(BLOCK_CATEGORIES).toUpperCase().includes('#F84109'));
  console.log(`agentkit-browser: ${pass} passed, ${fail} failed`);
  if (fail) process.exit(1);
}

main();
