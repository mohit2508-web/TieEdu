/**
 * Which blocks a mission's toolbox offers (pure, no Blockly), so tests can
 * check that every mission's answer can be built from its own toolbox.
 */

import { BLOCK, MISSIONS, isFreeMission, specToWorkspace } from '../agentkit';
import type { BBlock, Mission, SandboxDef } from '../agentkit';

export function typesIn(blocks: BBlock[] | undefined, out = new Set<string>()): Set<string> {
  for (const b of blocks || []) {
    for (let x: BBlock | undefined = b; x; x = x.next?.block) {
      out.add(x.type);
      for (const i of Object.values(x.inputs || {})) typesIn([i.block, i.shadow].filter(Boolean) as BBlock[], out);
    }
  }
  return out;
}

/**
 * Blocks unlock as the missions go: a mission offers every block type used by
 * its own reference answer and by the missions before it, so a child never
 * meets a block before the mission that teaches it.
 */
export function unlockedTypes(mission: Mission, sandbox: SandboxDef): Set<string> {
  const order = MISSIONS.filter((m) => m.sandbox === mission.sandbox);
  // A free agent gets every block its world's missions use, plus the everyday ones.
  const upto = isFreeMission(mission) ? order : order.slice(0, order.indexOf(mission) + 1);
  const types = new Set<string>([BLOCK.whenStart, BLOCK.say]);
  if (isFreeMission(mission)) [BLOCK.whenEvent, BLOCK.sayWith, BLOCK.ask, BLOCK.if, BLOCK.ifElse, BLOCK.not, BLOCK.logic, BLOCK.compare, BLOCK.forEach, BLOCK.whenever, BLOCK.done, BLOCK.never, BLOCK.noPii, BLOCK.count, BLOCK.text, BLOCK.number].forEach((t) => types.add(t));
  if (isFreeMission(mission) && sandbox.intents?.length) types.add(BLOCK.whenAbout);
  for (const m of upto) typesIn(specToWorkspace(m.reference, sandbox).blocks.blocks, types);
  if (mission.starter) typesIn(specToWorkspace(mission.starter, sandbox).blocks.blocks, types);
  if (types.has(BLOCK.ifElse)) types.add(BLOCK.if);
  if (types.has(BLOCK.if)) types.add(BLOCK.ifElse);
  if (types.has(BLOCK.never)) types.add(BLOCK.askBefore);
  types.delete(BLOCK.rawAction);
  types.delete(BLOCK.rawValue);
  return types;
}

/** Tool blocks with a slot instead of a choice list, as used by this or earlier missions' answers. */
export function slotVariants(mission: Mission, sandbox: SandboxDef): Array<{ tool: string; valueParams: string[] }> {
  const order = MISSIONS.filter((m) => m.sandbox === mission.sandbox);
  const out = new Map<string, string[]>();
  const walk = (bs: BBlock[] | undefined) => {
    for (const b of bs || [])
      for (let x: BBlock | undefined = b; x; x = x.next?.block) {
        const vp = x.extraState?.valueParams;
        if (x.type === BLOCK.tool && Array.isArray(vp) && vp.length) out.set(String(x.extraState?.tool), vp.map(String));
        for (const i of Object.values(x.inputs || {})) walk([i.block, i.shadow].filter(Boolean) as BBlock[]);
      }
  };
  for (const m of isFreeMission(mission) ? order : order.slice(0, order.indexOf(mission) + 1)) walk(specToWorkspace(m.reference, sandbox).blocks.blocks);
  return [...out].filter(([tool]) => mission.tools.includes(tool)).map(([tool, valueParams]) => ({ tool, valueParams }));
}
