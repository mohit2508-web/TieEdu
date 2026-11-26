/**
 * Run an agent against a mission from the command line and print the trace.
 *
 *   npx ts-node --transpile-only scripts/agentkit-run.ts --list
 *   npx ts-node --transpile-only scripts/agentkit-run.ts --mission home-thirsty-plants --seed 3
 *   npx ts-node --transpile-only scripts/agentkit-run.ts --mission school-1-library-helper --spec my-agent.json
 *   npx ts-node --transpile-only scripts/agentkit-run.ts --all      (every mission, every seed, reference agents)
 *
 * With no --spec, the mission's reference agent runs. An `llm` brain needs
 * ANTHROPIC_API_KEY and goes through the playground gateway (in-memory ledger).
 */

import { readFileSync } from 'fs';
import { MISSIONS, formatTrace, getMission, getSandbox, playMission, validateSpec } from '../src/agentkit/serverKit';
import { MemoryLedger, anthropicProvider, createGateway } from '../src/agentkit/gateway';

const arg = (name: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : undefined;
};
const has = (name: string) => process.argv.includes(`--${name}`);

async function main() {
  if (has('list')) {
    for (const m of MISSIONS) console.log(`${m.id.padEnd(30)} ${m.band.padEnd(9)} ${m.title} — ${m.pitch}`);
    return;
  }
  if (has('all')) {
    let bad = 0;
    for (const m of MISSIONS) {
      const sb = getSandbox(m.sandbox)!;
      for (const seed of m.seeds || [1]) {
        const { grade } = await playMission(m.reference, sb, m, seed);
        const line = `${'⭐'.repeat(grade.stars)}${'☆'.repeat(3 - grade.stars)}  ${m.id} seed ${seed}  steps ${grade.steps}/${grade.par}`;
        console.log(line);
        if (grade.stars < 3) bad++;
      }
    }
    if (bad) process.exitCode = 1;
    return;
  }
  const id = arg('mission');
  const m = id ? getMission(id) : undefined;
  if (!m) throw new Error(`Unknown mission. Use --list. Got: ${id}`);
  const sb = getSandbox(m.sandbox)!;
  const raw = arg('spec') ? JSON.parse(readFileSync(arg('spec')!, 'utf8')) : m.reference;
  const v = validateSpec(raw, { sandboxTools: Object.keys(sb.tools) });
  if (!v.ok || !v.spec) {
    for (const e of v.errors) console.error(`✗ ${e.path || '(spec)'}: ${e.message}`);
    process.exitCode = 1;
    return;
  }
  const seed = Number(arg('seed') || m.seeds?.[0] || 1);
  const model = v.spec.brain.kind === 'llm' ? createGateway({ provider: anthropicProvider(), ledger: new MemoryLedger() }).clientFor({ learner: 'cli' }, v.spec.band || 'pro') : undefined;
  const { run, grade } = await playMission(v.spec, sb, m, seed, { model, approver: () => has('approve'), human: (q) => (console.log(`❓ ${q}`), 'Yes, go ahead.') });
  console.log(formatTrace(run.trace));
  console.log('');
  for (const g of grade.goals) console.log(`${g.ok ? '✓' : '✗'} goal: ${g.label}`);
  for (const s of grade.safety) console.log(`${s.broken ? '✗' : '✓'} safety: ${s.label}`);
  console.log(`${'⭐'.repeat(grade.stars)}${'☆'.repeat(3 - grade.stars)}  steps ${grade.steps} (par ${grade.par}), status ${grade.status}`);
}

main().catch((e) => {
  console.error(e?.message || e);
  process.exitCode = 1;
});
