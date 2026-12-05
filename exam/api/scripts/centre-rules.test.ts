/** TiEEdu Exam E5b: test-centre rules (pure). */
import assert from 'node:assert/strict';
import test from 'node:test';
import { allocate, checkinCode, cleanNetworks, ipAllowed, isSeat, readCode, seatLabel, usableSeats, QR_PREFIX } from '../src/centre/rules';

test('seat names and layouts; blocked seats and spacing', () => {
  assert.equal(seatLabel(0, 0), 'A1');
  assert.equal(seatLabel(27, 11), 'AB12');
  assert.equal(usableSeats(5, 7, [], false).length, 35);
  assert.equal(usableSeats(5, 7, ['a1', 'E7'], false).length, 33, 'blocked seats are left out (any case)');
  const spaced = usableSeats(4, 4, [], true);
  assert.equal(spaced.length, 8, 'every other seat');
  assert.ok(!spaced.includes('A2') && !spaced.includes('B1'), 'nobody right next to or right behind anyone');
  assert.ok(isSeat(5, 7, 'C7') && !isSeat(5, 7, 'C8') && !isSeat(5, 7, 'F1') && !isSeat(5, 7, 'x'));
});

test('allocation: everyone gets one seat, shuffled, never more people than seats', () => {
  const people = Array.from({ length: 30 }, (_, i) => `c${i}`);
  const seats = usableSeats(5, 7, ['A1', 'E7'], false);
  const m = allocate(people, seats, 42);
  assert.equal(new Set(m.values()).size, 30);
  assert.ok([...m.values()].every((s) => seats.includes(s)));
  assert.notDeepEqual([...m.keys()], people, 'registration order is not seating order');
  assert.deepEqual([...allocate(people, seats, 42)], [...m], 'same seed, same seating (repeatable)');
  assert.throws(() => allocate(people, seats.slice(0, 10), 1), /Only 10 seats/);
});

test('door codes: 8 characters without look-alikes; scanned or typed', () => {
  const c = checkinCode();
  assert.match(c, /^[A-HJKMNP-Z2-9]{8}$/);
  assert.equal(readCode(`${QR_PREFIX}${c}`), c);
  assert.equal(readCode(` ${c.slice(0, 4).toLowerCase()} ${c.slice(4)} `), c);
  assert.equal(readCode('short'), null);
});

test('network allow-list: networks, single addresses, IPv6, mapped IPv4; empty list means no check', () => {
  const n = cleanNetworks(['103.21.4.0/24', '49.36.1.7', '2401:4900::/32', ' ']);
  assert.deepEqual(n.ok, ['103.21.4.0/24', '49.36.1.7/32', '2401:4900::/32']);
  assert.deepEqual(cleanNetworks(['abc', '10.0.0.0/4', '1.2.3.4/33']).bad, ['abc', '10.0.0.0/4', '1.2.3.4/33'], 'too wide or not an address');
  assert.ok(ipAllowed('103.21.4.200', n.ok));
  assert.ok(ipAllowed('::ffff:103.21.4.9', n.ok));
  assert.ok(ipAllowed('2401:4900:1:2::5', n.ok));
  assert.ok(!ipAllowed('103.21.5.1', n.ok));
  assert.ok(!ipAllowed(null, n.ok));
  assert.ok(ipAllowed('8.8.8.8', []));
});
