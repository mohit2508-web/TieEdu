import crypto from 'node:crypto';
import net from 'node:net';

/**
 * TiEEdu Exam E5b: test-centre rules (TIEEDU_EXAM_PORTAL_PLAN.md §7.1 L4).
 * Pure: no I/O.
 */

/** Row letters A..Z, then AA..AN; seats "A1", "B12". */
export function rowLabel(i: number): string {
  return i < 26 ? String.fromCharCode(65 + i) : `A${String.fromCharCode(65 + i - 26)}`;
}
export const seatLabel = (r: number, c: number) => `${rowLabel(r)}${c + 1}`;

/** Every usable seat, row by row; with spacing, only every other seat (a checkerboard, so nobody sits right next to or behind anyone). */
export function usableSeats(rows: number, cols: number, blocked: string[], spacing: boolean): string[] {
  const out: string[] = [];
  const off = new Set(blocked.map((b) => b.toUpperCase()));
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    if (spacing && (r + c) % 2 === 1) continue;
    const s = seatLabel(r, c);
    if (!off.has(s)) out.push(s);
  }
  return out;
}

/** Valid seat names for this layout (for blocking or moving). */
export function isSeat(rows: number, cols: number, s: string): boolean {
  const m = /^([A-Z]{1,2})(\d{1,2})$/.exec(s.toUpperCase());
  if (!m) return false;
  for (let r = 0; r < rows; r++) if (rowLabel(r) === m[1]) return Number(m[2]) >= 1 && Number(m[2]) <= cols;
  return false;
}

/** Shuffles who sits where (people who registered together do not end up together). */
export function allocate(candidateIds: string[], seats: string[], seed: number): Map<string, string> {
  if (candidateIds.length > seats.length) throw new Error(`Only ${seats.length} seats for ${candidateIds.length} candidates.`);
  const order = [...candidateIds];
  let x = seed >>> 0 || 1;
  const rnd = () => ((x = (Math.imul(x ^ (x >>> 15), 0x2c1b3c6d) + 0x9e3779b9) >>> 0) / 2 ** 32);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return new Map(order.map((id, i) => [id, seats[i]]));
}

/** Door code: 8 characters without look-alikes (no 0/O, 1/I/L). */
const ALPHA = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export function checkinCode(): string {
  const b = crypto.randomBytes(8);
  return [...b].map((v) => ALPHA[v % ALPHA.length]).join('');
}
export const QR_PREFIX = 'TIEEDU-CHECKIN:';
/** Accepts what a scanner reads (with the prefix) or what an invigilator types (any case, spaces). */
export function readCode(raw: string): string | null {
  const s = raw.trim().toUpperCase().replace(QR_PREFIX, '').replace(/[\s-]/g, '');
  return /^[A-Z0-9]{8}$/.test(s) ? s : null;
}

// ---------------------------------------------------------------------------
// Network allow-list
// ---------------------------------------------------------------------------

/** "10.20.0.0/16", "103.1.2.3" (one address) or an IPv6 network. Returns the cleaned list or the bad entries. */
export function cleanNetworks(list: string[]): { ok: string[]; bad: string[] } {
  const ok: string[] = [];
  const bad: string[] = [];
  for (const raw of list.map((x) => x.trim()).filter(Boolean)) {
    const [addr, bits] = raw.split('/');
    const fam = net.isIP(addr);
    const max = fam === 4 ? 32 : 128;
    const n = bits === undefined ? max : Number(bits);
    if (!fam || !Number.isInteger(n) || n < (fam === 4 ? 8 : 32) || n > max) bad.push(raw);
    else ok.push(`${addr}/${n}`);
  }
  return { ok: [...new Set(ok)], bad };
}

export function ipAllowed(ip: string | null | undefined, networks: string[]): boolean {
  if (!networks.length) return true; // no list = no check (the console warns)
  if (!ip) return false;
  const addr = ip.startsWith('::ffff:') && net.isIPv4(ip.slice(7)) ? ip.slice(7) : ip;
  const fam = net.isIP(addr);
  if (!fam) return false;
  const bl = new net.BlockList();
  for (const n of networks) {
    const [a, b] = n.split('/');
    const f = net.isIP(a);
    if (f) bl.addSubnet(a, Number(b), f === 4 ? 'ipv4' : 'ipv6');
  }
  return bl.check(addr, fam === 4 ? 'ipv4' : 'ipv6');
}
