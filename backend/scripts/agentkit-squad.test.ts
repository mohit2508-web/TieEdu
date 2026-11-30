/**
 * W4 part 2: Squads. Safety rules first: invite code only, children with
 * children, a guardian's yes, preset messages only.
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import { SQUAD_LIMITS, SQUAD_MESSAGES, SQUAD_ROLES, isSafeSquadName, isSquadCode, roleFor, squadNameChoices } from '../src/agentkit/kit';
import { MemoryLabStore, approveConsent, requestConsent, setProfile } from '../src/agentkit/labStore';
import { MemorySquadStore, createSquad, joinSquad, leaveSquad, mySquad, newSquadCode, sendSquadMessage } from '../src/agentkit/squadStore';

test('squad rules: safe names, codes, rotating roles, preset messages', () => {
  const names = squadNameChoices('u1');
  assert.equal(names.length, 6);
  assert.ok(names.every(isSafeSquadName));
  for (const bad of ['The Brave', 'Riya and friends', 'The Brave Falcons!', 'the brave falcons', 42]) assert.equal(isSafeSquadName(bad), false, String(bad));
  assert.equal(isSquadCode('ABC234'), true);
  assert.equal(isSquadCode('ABC10O'), false, 'no look-alike characters');
  assert.deepEqual([0, 1, 2, 3].map((w) => roleFor(0, w).id), SQUAD_ROLES.map((r) => r.id), 'one role a week, in turn');
  assert.notEqual(roleFor(0, 5).id, roleFor(1, 5).id, 'members have different roles in a week');
  assert.ok(SQUAD_MESSAGES.every((m) => m.text.hi && m.text.en && !/\d{6,}|@|http/.test(m.text.en)));
});

async function kid(d: { store: MemoryLabStore; mail: any }, uid: string, name: string, band = 'builder', consent = true) {
  await setProfile(d, uid, { band, display_name: name });
  if (band !== 'pro' && consent) {
    const before = d.mail.sent.length;
    await requestConsent(d, uid, { guardian_email: `${uid}@example.com` }, 'https://tieedu.in');
    await approveConsent(d, d.mail.sent[before].split('token=')[1]);
  }
}

test('squads: who may join, the code, full squads, messages, leaving', async () => {
  const sent: string[] = [];
  const mail = Object.assign(async (_to: string, link: string) => (sent.push(link), true), { sent });
  const lab = { store: new MemoryLabStore(), mail };
  const d = { squads: new MemorySquadStore(), lab };

  await assert.rejects(createSquad(d, 'nobody', { name: squadNameChoices('x')[0] }), /Passport/);
  await kid(lab, 'k0', 'Tiny Owl', 'explorer', false);
  await assert.rejects(createSquad(d, 'k0', { name: squadNameChoices('x')[0] }), /grown-up/, 'a child without a guardian yes cannot');

  await kid(lab, 'k1', 'Blue Falcon');
  await assert.rejects(createSquad(d, 'k1', { name: 'My cool squad' }), /squad names shown/);
  const made = (await createSquad(d, 'k1', { name: 'The Brave Falcons', emoji: '🦅' })).squad!;
  assert.equal(made.minors, true);
  assert.equal(made.size, 1);
  assert.ok(isSquadCode(made.code));
  await assert.rejects(createSquad(d, 'k1', { name: 'The Swift Pandas' }), /already in a squad/);

  // an adult with the children's code gets the same answer as a wrong code
  await kid(lab, 'adult', 'Mighty Lynx', 'pro');
  const adultTry = await joinSquad(d, 'adult', { code: made.code }).catch((e) => e.message);
  const wrongTry = await joinSquad(d, 'adult', { code: 'ZZZZZZ' }).catch((e) => e.message);
  assert.equal(adultTry, wrongTry, 'cannot tell a children’s squad exists');
  await assert.rejects(joinSquad(d, 'adult', { code: 'abc' }), /6 letters/);

  await kid(lab, 'k2', 'Swift Otter', 'explorer');
  const joined = (await joinSquad(d, 'k2', { code: made.code.toLowerCase() })).squad!;
  assert.equal(joined.size, 2);
  assert.deepEqual(joined.members.map((m) => m.name), ['Blue Falcon', 'Swift Otter']);
  assert.equal(joined.feed[0].text.en, 'Hi squad!', 'joining says hi');
  assert.notEqual(joined.members[0].role.id, joined.members[1].role.id);
  assert.equal(JSON.stringify(joined).includes('k1'), false, 'no account ids');
  assert.equal(JSON.stringify(joined).includes('@'), false, 'no emails');

  for (let i = 3; i <= SQUAD_LIMITS.max; i++) {
    await kid(lab, `k${i}`, `Happy Koala`);
    await joinSquad(d, `k${i}`, { code: made.code });
  }
  await kid(lab, 'k9', 'Lucky Yak');
  await assert.rejects(joinSquad(d, 'k9', { code: made.code }), /full/);

  // messages: presets only, a daily cap
  await assert.rejects(sendSquadMessage(d, 'k2', { msg: 'my number is 98765' }), /Pick one/);
  const after = await sendSquadMessage(d, 'k2', { msg: 'arena' });
  assert.equal(after.squad!.feed.at(-1)!.text.en, 'Ready for this week’s Arena?');
  assert.equal(after.squad!.feed.at(-1)!.you, true);
  for (let i = 0; i < SQUAD_LIMITS.messagesPerDay - 2; i++) await sendSquadMessage(d, 'k2', { msg: 'great' });
  await assert.rejects(sendSquadMessage(d, 'k2', { msg: 'great' }), /enough messages/);
  await assert.rejects(sendSquadMessage(d, 'k9', { msg: 'hi' }), /not in a squad/);

  // a new code: only the maker; leaving changes the code too
  await assert.rejects(newSquadCode(d, 'k2'), /maker/);
  const fresh = (await newSquadCode(d, 'k1')).squad!.code;
  assert.notEqual(fresh, made.code);
  await assert.rejects(joinSquad(d, 'k9', { code: made.code }), /No squad/);
  await leaveSquad(d, 'k2');
  const codeAfterLeave = (await mySquad(d, 'k1')).squad!.code;
  assert.notEqual(codeAfterLeave, fresh, 'someone left: a new code');
  assert.equal((await mySquad(d, 'k2')).squad, null);
  // the last one out closes the squad
  for (const u of ['k1', 'k3', 'k4', 'k5']) await leaveSquad(d, u);
  assert.equal(d.squads.squads.size, 0);
});
