/**
 * Fellowship HQ phase 9 — the public pages say only what we can keep.
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import { allPublicText, fellowshipPublic, trackPublic } from '../src/fellowship/publicContent';
import { checkClaims } from '../src/fellowship/claims';
import { TRACK_RULE } from '../src/fellowship/scoring';
import { BAR } from '../src/fellowship/delivery';

test('every public sentence passes the claims checker', () => {
  const texts = allPublicText();
  assert.ok(texts.length > 60);
  for (const t of texts) assert.equal(checkClaims(t).status, 'clear', `${t} -> ${JSON.stringify(checkClaims(t))}`);
});

test('the public numbers come from the rules the system enforces', () => {
  const f = fellowshipPublic();
  assert.equal(f.bar.length, 7);
  assert.match(f.bar[0], new RegExp(`${BAR.attendance_pct}%`));
  assert.match(f.bar[1], new RegExp(String(BAR.hours)));
  assert.match(trackPublic('fde').entry_rule, new RegExp(`${TRACK_RULE.fde.track} or more`));
  assert.match(trackPublic('development').entry_rule, new RegExp(`coding ${TRACK_RULE.development.coding}`));
  for (const t of ['standard', 'development', 'fde'] as const) {
    const p = trackPublic(t);
    assert.equal(p.blocks.length, 4);
    assert.equal(p.agents.length, 3, `${t} lists its three agents`);
  }
  assert.ok(f.ladder.some((l) => /never promise/.test(l.level)));
});
