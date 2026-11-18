// Module 20 — PYQ & Exam Room. Built LAST (index.ts imports it after modules 1–19),
// because the PYQ map and must-do list are generated from the lesson registry.
import type { CourseLesson, CourseModule } from '../db';
import { md, table, type BlockSpec } from '../nineBlocks';
import { COURSE_ID, M, TOPIC_LESSONS, placeOptions, testBank, type Q, type TQ } from './helpers';
import { PYQ_STATS, PYQ_PAPERS, PYQ_UNIVERSITIES, PYQ_YEARS } from './pyqAnalysis';
import { GUESS_PAPERS, repeatShare, tierTag, type GuessPaper, type GuessQuestion } from './guessPapers';

const ID = M(20);

/** "M10 · L2" style label for a lesson id cns-mX-Y. */
const where = (id: string) => {
  const m = /^cns-m(\d+)-(\d+)$/.exec(id);
  return m ? `M${m[1]} · L${m[2]}` : id;
};
const titleOf = (id: string) => {
  for (const list of TOPIC_LESSONS.values()) for (const l of list) if (l.id === id) return l.title;
  return '';
};
const TIER_ICON: Record<string, string> = { most: '🔴', often: '🟠', sometimes: '🟡', rare: '⚪' };

function room(id: string, sort: number, title: string, summary: string, minutes: number, blocks: BlockSpec[], quiz: Q[]): CourseLesson {
  return {
    id,
    module_id: ID,
    title,
    summary,
    sort_order: sort,
    duration_minutes: minutes,
    xp_reward: 40,
    video: null,
    blocks: blocks.map((spec, i) => ({ id: `${id}-b${String(i + 1).padStart(2, '0')}`, block_type: spec.block_type, block_order: i + 1, payload: spec.payload })),
    quiz: {
      id: `quiz-${id}`,
      passing_percent: 60,
      questions: quiz.map(([prompt, options, correct, explanation], i) => ({
        id: `${id}-q${i + 1}`,
        prompt,
        ...placeOptions(`${id}-q${i + 1}`, options, correct),
        explanation,
      })),
    },
  };
}

const intro = (points: string[]): BlockSpec => ({ block_type: 'objective', payload: { title: 'In 30 seconds', objectives: points } });
const tip = (title: string, text: string): BlockSpec => ({ block_type: 'callout', payload: { style: 'tip', title, text } });
const warn = (title: string, text: string): BlockSpec => ({ block_type: 'callout', payload: { style: 'warning', title, text } });
const card = (points: string[]): BlockSpec => ({ block_type: 'summary', payload: { title: 'Revision card', points } });

// ---------------------------------------------------------------------------
// 20.1 PYQ map — generated
// ---------------------------------------------------------------------------
const sorted = [...PYQ_STATS].sort((a, b) => b.papers - a.papers);
const mapRows = sorted.map((s) => [
  `${TIER_ICON[s.tier]} ${s.topic}`,
  `${s.papers}/${s.of} (${s.pct}%)`,
  [s.short && `${s.short}× short`, s.medium && `${s.medium}× 5–8`, s.long && `${s.long}× 10+`].filter(Boolean).join(', '),
  s.last,
  (TOPIC_LESSONS.get(s.topic) || []).map((l) => where(l.id)).join(', '),
]);

// Weightage by term (share of all topic appearances).
const termOf = (lessons: { id: string }[]) => {
  const n = Number(/^cns-m(\d+)-/.exec(lessons[0]?.id || '')?.[1] || 0);
  return n <= 6 ? 'Term 1' : n <= 12 ? 'Term 2' : 'Term 3';
};
const termTotals: Record<string, number> = { 'Term 1': 0, 'Term 2': 0, 'Term 3': 0 };
for (const s of PYQ_STATS) termTotals[termOf(TOPIC_LESSONS.get(s.topic) || [])] += s.papers;
const termSum = Object.values(termTotals).reduce((a, b) => a + b, 0) || 1;

// ---------------------------------------------------------------------------
// 20.2 Must-do list — generated from 🔴 + 🟠 topics with their real wordings
// ---------------------------------------------------------------------------
const mustDo = sorted
  .filter((s) => s.tier === 'most' || s.tier === 'often')
  .map((s, i) => {
    const lessons = TOPIC_LESSONS.get(s.topic) || [];
    const asked = lessons.flatMap((l) => l.asked).slice(0, 2);
    const qs = asked.map(([y, q]) => `  - *(${y})* ${q}`).join('\n');
    return `**${i + 1}. ${TIER_ICON[s.tier]} ${s.topic}** — ${s.papers}/${s.of} papers · study ${lessons.map((l) => where(l.id)).join(', ')}\n${qs}`;
  })
  .join('\n\n');

// ---------------------------------------------------------------------------
// Guess papers — generated
// ---------------------------------------------------------------------------
const qLine = (n: string, q: GuessQuestion) =>
  `**${n}.** ${q.q} *[${q.m} marks · ${tierTag(q.topic)} papers]*`;
const keyLine = (n: string, q: GuessQuestion) =>
  `- **${n}** → ${where(q.ref)} *${titleOf(q.ref)}*${q.key ? ` — **Answer: ${q.key}**` : ''}`;

function paperBlocks(p: GuessPaper): BlockSpec[] {
  const share = repeatShare(p);
  const sec = (label: string, list: GuessQuestion[], prefix: string) =>
    `### ${label}\n\n${list.map((q, i) => qLine(`${prefix}${i + 1}`, q)).join('\n\n')}`;
  return [
    intro([
      `${p.title}: 3 hours, 100 marks — Section A 10 × 2 (all), Section B 6 of 8 × 5, Section C 5 of 7 × 10`,
      `${share.pct}% of the marks on this paper (${share.repeatMarks} of ${share.totalMarks}) come from topics asked in at least 30% of the ${PYQ_PAPERS} past papers we analysed`,
      'Write it on paper under a timer, then mark yourself with the answer guide below',
      'Every question links to the lesson that holds its model answer at the right marks level',
    ]),
    warn('Honest note', `No guess paper can promise what your examiner will set. This paper is built from real counts: each tag shows how many of the ${PYQ_PAPERS} papers (${PYQ_UNIVERSITIES} universities, ${PYQ_YEARS}) asked that topic.`),
    md(sec('Section A — answer all (10 × 2 = 20)', p.a, 'A')),
    md(sec('Section B — answer any six (6 × 5 = 30)', p.b, 'B')),
    md(sec('Section C — answer any five (5 × 10 = 50)', p.c, 'C')),
    md(`### Answer guide — where each model answer is\n\n${[
      ...p.a.map((q, i) => keyLine(`A${i + 1}`, q)),
      ...p.b.map((q, i) => keyLine(`B${i + 1}`, q)),
      ...p.c.map((q, i) => keyLine(`C${i + 1}`, q)),
    ].join('\n')}`),
    tip('How to mark yourself', 'Open each linked lesson’s "Write it in the exam" block for that marks level. Give yourself the marks only for the points it lists that you actually wrote (definition, diagram with labels, steps, example, limitation). Numericals: full marks only with correct working AND the final answer.'),
    card([
      `${share.pct}% of marks from repeat topics`,
      'Time: A 25 min · B 60 min · C 85 min · check 10 min',
      'Draw the diagram first in every 10-mark answer',
    ]),
  ];
}

const guessQuiz = (p: GuessPaper): Q[] => {
  const share = repeatShare(p);
  return [
    ['How many questions must you attempt in Section B of the guess paper?', ['All 8', '6 of 8', '5 of 7', '10'], 1, '6 × 5 = 30 marks.'],
    ['How many marks does Section C carry in total?', ['20', '30', '50', '100'], 2, '5 × 10.'],
    [`What share of this paper’s marks comes from topics asked in ≥ 30% of past papers?`, [`${share.pct}%`, '100%', '10%', '0%'], 0, 'Computed from the PYQ counts.'],
    ['Where do you find the model answer for a guess-paper question?', ['Nowhere', 'In the linked lesson’s "Write it in the exam" block', 'In the cover image', 'In the certificate'], 1, 'Answer guide.'],
    ['In a 10-mark answer, what should you draw first?', ['Nothing', 'The diagram', 'A table of contents', 'A conclusion'], 1, 'Diagrams carry marks.'],
  ];
};

// ---------------------------------------------------------------------------
// Module 20
// ---------------------------------------------------------------------------
const lessons: CourseLesson[] = [
  room('cns-m20-1', 1, 'PYQ Map: What Has Been Asked, Topic by Topic',
    `Every topic family from ${PYQ_PAPERS} real end-semester papers, ranked by how often it was asked, with its marks profile and the lessons that teach it.`, 25, [
      intro([
        `${PYQ_PAPERS} end-semester papers from ${PYQ_UNIVERSITIES} universities (${PYQ_YEARS}) were read question by question`,
        'Wording variants were merged into topic families, then counted once per paper',
        '🔴 most papers (≥ 50%) · 🟠 often (30–49%) · 🟡 sometimes (15–29%) · ⚪ rare (< 15%)',
        'Study 🔴 and 🟠 first — they are where most marks come from',
      ]),
      warn('Read the numbers honestly', 'No topic reached 70% of papers, so nothing here is "guaranteed". The top topic, RSA numericals, came in 69% of papers. Use the counts to set priorities, and still cover the whole syllabus.'),
      table('Weightage by term (share of all topic appearances)', ['Term', 'Share'], Object.entries(termTotals).map(([t, n]) => [t, `${Math.round((100 * n) / termSum)}%`])),
      table('All topics, most asked first', ['Topic', 'Papers', 'Asked as', 'Last asked', 'Study'], mapRows),
      card([
        'Top: RSA numerical · IPSec · firewalls · MAC · Diffie–Hellman · digital signature · Euclid/inverse',
        '🔴 ≥ 50% · 🟠 30–49% · 🟡 15–29% · ⚪ < 15%',
        'Use counts for priority, not as guarantees',
      ]),
    ], [
      ['Which topic was asked in the most papers?', ['Radix-64', 'RSA numerical', 'S-DES', 'Whirlpool'], 1, '22 of 32.'],
      ['🟠 means a topic was asked in:', ['≥ 50% of papers', '30–49% of papers', '< 15% of papers', 'Every paper'], 1, 'Tier rule.'],
      ['How were wording variants handled?', ['Counted separately', 'Merged into one topic family', 'Ignored', 'Guessed'], 1, 'Canonical topics.'],
      ['Did any topic reach 70% of papers?', ['Yes, many', 'No — the top was 69%', 'Yes, all', 'Unknown'], 1, 'Honest counts.'],
      ['What should you study first?', ['⚪ rare topics', '🔴 and 🟠 topics', 'Only Term 1', 'Nothing'], 1, 'Priority by count.'],
    ]),
  room('cns-m20-2', 2, 'Must-Do List: The Repeat Topics with Real Questions',
    'Every 🔴 and 🟠 topic with two real past-paper wordings and the lesson to study — the shortest path to most of the marks.', 25, [
      intro([
        'Only topics asked in at least 30% of papers are on this list',
        'Each comes with two real wordings (year shown, university never)',
        'Do the linked lesson’s 2, 5 and 10-mark answers for every item',
        'Tick them off in order — the list is sorted by frequency',
      ]),
      md(mustDo),
      card(['Finish this list first', 'Then 🟡 topics', 'Then the guess papers under a timer']),
    ], [
      ['The must-do list contains topics asked in at least:', ['10% of papers', '30% of papers', '90% of papers', '100% of papers'], 1, '🔴 + 🟠.'],
      ['Years shown next to questions are:', ['Invented', 'From the real papers', 'Random', 'Future dates'], 1, 'Real papers.'],
      ['University names are shown:', ['Always', 'Never', 'Only for RSA', 'Only in Term 3'], 1, 'Owner’s rule.'],
      ['The list is sorted by:', ['Alphabet', 'Frequency in past papers', 'Module order', 'Difficulty'], 1, 'Most asked first.'],
      ['After the must-do list you should do:', ['Nothing', '🟡 topics and the guess papers', 'Only ⚪ topics', 'Skip revision'], 1, 'Then widen.'],
    ]),
  room('cns-m20-3', 3, 'Numerical Room: Every Numerical Type in One Place',
    'Each numerical type that appears in papers: the formula, a solved past-paper example with its answer, and the lesson with full working.', 30, [
      intro([
        'Numericals are the most reliable marks — the answer is either right or wrong',
        'Learn the formula, then do the solved example without looking',
        'Every answer here was computed by program before being written',
        'Show working: most marks are for steps, not just the final number',
      ]),
      table('Numerical types (all answers verified)', ['Type', 'Key formula', 'Past-paper example', 'Answer', 'Lesson'], [
        ['Caesar / additive', 'C = (P + k) mod 26', 'Decrypt YMJTYMJWXNIJTKXNQJSHJ, k = 5', 'THE OTHER SIDE OF SILENCE', 'M2 · L1'],
        ['Vigenère', 'Cᵢ = Pᵢ + Kᵢ mod 26', 'EXPLANATION, key LEG', 'PBVWETLXOZR', 'M2 · L3'],
        ['Playfair', 'row → right, column → down, box → swap', 'INSTRUMENTS, key MONARCHY', 'GATLMZCLRQXA', 'M2 · L2'],
        ['Hill (2 × 2)', 'C = KP; K⁻¹ = det⁻¹·adj', 'HELP, K = [[3,3],[2,5]]', 'HIAT; K⁻¹ = [[15,17],[20,9]]', 'M2 · L3'],
        ['Rail fence', 'zigzag, read rails', 'SAVETHEKINGFROMATTACK, 3 rails', 'STIRTKAEHKNFOATCVEGMA', 'M2 · L4'],
        ['Euclid gcd', 'gcd(a,b) = gcd(b, a mod b)', 'gcd(1970, 1066)', '2', 'M3 · L1'],
        ['Inverse (ext. Euclid)', 't = t1 − q·t2', '550⁻¹ mod 1759 · 1234⁻¹ mod 4321', '355 · 3239', 'M3 · L1'],
        ['Fermat / mod power', 'aᵏ ≡ a^(k mod (p−1))', '2¹⁰⁰ mod 7', '2', 'M3 · L2'],
        ['Euler φ', 'n ∏(1 − 1/p)', 'φ(300), φ(35)', '80, 24', 'M3 · L2'],
        ['Primitive roots', 'g^((p−1)/q) ≠ 1', 'roots of 11, 13', '2,6,7,8 · 2,6,7,11', 'M3 · L2'],
        ['CRT', 'x = Σ aᵢMᵢyᵢ mod M', 'x ≡ 2, 3, 2 (mod 3, 5, 7)', '23', 'M3 · L3'],
        ['Miller–Rabin', 'n−1 = 2ᵏq; a^q, square', 'n = 61 · n = 341, a = 2', 'probably prime · composite', 'M3 · L3'],
        ['GF(2ⁿ) multiply', 'XOR add, reduce by m(x)', '(x³+x²+x+1)(x³+1) mod x⁴+x³+1', 'x³ + x', 'M3 · L4'],
        ['DES S-box', 'row bits 1,6; column bits 2–5', 'S1(011011)', '0101', 'M4 · L2'],
        ['AES MixColumns', '[02 03 01 01] in GF(2⁸)', 'column db 13 53 45', '8e 4d a1 bc', 'M5 · L2'],
        ['MAC key search', '2^(k−n) keys match', 'k = 56, n = 32', '2²⁴', 'M7 · L2'],
        ['Birthday', 'k ≈ 1.18√N', 'N = 365', '23', 'M8 · L2'],
        ['SHA-512 padding', 'L + p ≡ 896 mod 1024', 'L = 1500', '420 bits, 2 blocks', 'M9 · L1'],
        ['RSA', 'C = Mᵉ, d = e⁻¹ mod φ', 'p 3, q 11, e 7, M 5 · p 17, q 11, e 7, M 88', 'd 3, C 14 · d 23, C 11', 'M10 · L2–3'],
        ['RSA find M', 'factor n → d → Cᵈ', 'C 8, e 13, n 33', 'M = 2', 'M10 · L3'],
        ['ElGamal', 'C₁ = e₁ʳ, C₂ = P·e₂ʳ', 'p 11, e₁ 2, d 3, r 4, P 7', '(5, 6)', 'M11 · L2'],
        ['ECC', 'λ, x₃ = λ² − x₁ − x₂', '(18,20)+(6,4) on E₂₃(1,1)', '(11, 20); 2P = (12, 19)', 'M11 · L3'],
        ['ElGamal signature', 'S₂ = (M − dS₁)r⁻¹ mod (p−1)', 'p 11, e₁ 2, d 3, r 7, M 5', '(7, 2)', 'M12 · L3'],
        ['DSS', 'S₂ = (h + dS₁)r⁻¹ mod q', 'p 23, q 11, e₁ 9, d 8, r 5, h 6', '(8, 3)', 'M12 · L4'],
        ['Diffie–Hellman', 'K = gˣʸ mod p', 'g 7, p 23, x 3, y 6 · q 353, α 3, 97, 233', '18 · 160', 'M14 · L1'],
        ['Radix-64', '24 bits → 4 × 6 bits', 'slide bytes for "new"', 'kZqI', 'M17 · L2'],
      ]),
      tip('Exam routine for every numerical', '1) Write the formula. 2) Write every given value. 3) Show each step with "mod" reduced. 4) Box the answer. 5) Verify (decrypt back, or check the congruence).'),
      card(['Formula → values → steps → boxed answer → check', 'RSA: d = e⁻¹ mod φ(n)', 'DH: K = R₂ˣ = R₁ʸ', 'CRT: M, Mᵢ, yᵢ, sum mod M']),
    ], [
      ['RSA p = 3, q = 11, e = 7: d =', ['3', '7', '11', '20'], 0, '7 × 3 = 21 ≡ 1 mod 20.'],
      ['DH g = 7, p = 23, x = 3, y = 6: K =', ['18', '21', '4', '7'], 0, 'Example 15.1.'],
      ['CRT x ≡ 2, 3, 2 (mod 3, 5, 7):', ['23', '105', '53', '8'], 0, 'M = 105.'],
      ['Playfair INSTRUMENTS / MONARCHY starts with:', ['GA', 'IN', 'TL', 'XA'], 0, 'IN → GA.'],
      ['SHA-512 padding for L = 1500:', ['420', '476', '128', '896'], 0, '896 − 476.'],
    ]),
  room('cns-m20-4', 4, 'Diagram Room: 30 Diagrams to Draw from Memory',
    'The diagrams that carry marks in 5 and 10-mark answers, each with the labels examiners look for. Draw on paper, then check against the lesson.', 30, [
      intro([
        'In 10-mark answers the diagram often carries 3–4 marks',
        'Draw each one from memory in under 3 minutes, then compare with the lesson',
        'Label every box and arrow — unlabeled diagrams lose marks',
        'Re-draw the ones you got wrong the next day',
      ]),
      table('Must-draw diagrams', ['#', 'Diagram', 'Labels that must appear', 'Lesson'], [
        ['1', 'Network security model', 'sender, two transformations, channel, keys, trusted third party, opponent', 'M1 · L1'],
        ['2', 'Passive vs active attack tree', 'release of contents, traffic analysis; masquerade, replay, modification, DoS', 'M1 · L2'],
        ['3', 'Symmetric cipher model', 'plaintext, E, key, ciphertext, D, secure channel for key', 'M10 · L1'],
        ['4', 'Feistel round', 'L, R, F, Kᵢ, XOR, swap', 'M4 · L1'],
        ['5', 'DES overall structure', 'IP, 16 rounds, 32-bit swap, IP⁻¹, key schedule', 'M4 · L2'],
        ['6', 'DES round function', 'E 32→48, ⊕ K, S1–S8 48→32, P', 'M4 · L2'],
        ['7', 'DES key schedule', 'PC-1, C/D 28, shifts, PC-2 48', 'M4 · L3'],
        ['8', '3DES EDE', 'E K1, D K2, E K3 and reverse', 'M4 · L4'],
        ['9', 'AES encryption', 'initial AddRoundKey, 9 full rounds, last round without MixColumns', 'M5 · L1'],
        ['10', 'AES key expansion g()', 'RotWord, SubWord, Rcon, XOR', 'M5 · L3'],
        ['11', 'CBC mode', 'IV, ⊕ before E, chaining', 'M6 · L1'],
        ['12', 'CTR mode', 'counter, E, ⊕ with plaintext', 'M6 · L1'],
        ['13', 'MAC three uses', '(a) M‖C, (b) E(K2, M‖C), (c) E then C', 'M7 · L2'],
        ['14', 'HMAC', 'K⁺ ⊕ ipad, inner H, K⁺ ⊕ opad, outer H', 'M7 · L3'],
        ['15', 'Hash uses (a)–(d)', 'four variants with keys/secret S', 'M8 · L1'],
        ['16', 'SHA-512 overall', 'blocks, F, + mod 2⁶⁴, H₀ … H_N', 'M9 · L1'],
        ['17', 'SHA-512 round', 'Ch, Maj, Σ₀, Σ₁, Wₜ, Kₜ, T1, T2', 'M9 · L3'],
        ['18', 'Public-key encryption vs authentication', 'PUa/PRa vs PRb/PUb', 'M10 · L1'],
        ['19', 'ElGamal cryptosystem', 'keygen, C₁, C₂, decryption', 'M11 · L2'],
        ['20', 'Digital signature on digest', 'hash, sign with PRa, verify with PUa', 'M12 · L1'],
        ['21', 'DSS scheme', 'S₁, S₂, V = S₁ check', 'M12 · L4'],
        ['22', 'Needham–Schroeder', '5 messages with Rₐ, R_B − 1', 'M13 · L2'],
        ['23', 'Kerberos', 'AS, TGS, server; 6 messages; tickets and keys', 'M13 · L3'],
        ['24', 'Diffie–Hellman (+ MITM)', 'R₁, R₂, K; Eve with two keys', 'M14 · L1–2'],
        ['25', 'X.509 certificate', '11 fields, CA signature', 'M14 · L3'],
        ['26', 'Firewall DMZ configuration', 'boundary router, external FW, DMZ servers, internal FW, LAN', 'M16 · L3'],
        ['27', 'PGP confidentiality + authentication', 'H, EP(PRa), Z, EC(Ks), EP(PUb, Ks)', 'M17 · L1'],
        ['28', 'SSL handshake', '4 phases, 13 messages', 'M18 · L4'],
        ['29', 'IPSec transport vs tunnel; AH; ESP', 'headers, trailer, authenticated/encrypted spans', 'M19 · L1–2'],
        ['30', 'SET dual signature', 'PI, OI, PIMD, OIMD, POMD, E(KRc)', 'M19 · L3'],
      ]),
      card(['Label every box and arrow', 'Draw first, then write points around it', 'Keys: name whose key and which half (public/private)']),
    ], [
      ['In the DES round function diagram, the expansion is:', ['32 → 48', '48 → 32', '64 → 56', '56 → 48'], 0, 'E box.'],
      ['How many messages are in the Kerberos diagram?', ['4', '5', '6', '8'], 2, 'Fig. 15.8.'],
      ['The AES last round omits:', ['SubBytes', 'MixColumns', 'ShiftRows', 'AddRoundKey'], 1, 'Final round.'],
      ['In the DMZ diagram, the web server sits:', ['Inside the internal LAN', 'In the DMZ between external and internal firewalls', 'Outside the boundary router', 'On the client'], 1, 'Public servers.'],
      ['The SET dual signature encrypts POMD with:', ['Bank’s public key', 'Customer’s private key', 'Merchant’s private key', 'Session key'], 1, 'KRc.'],
    ]),
  room('cns-m20-5', 5, 'Traps Sheet: Slide Errors and Classic Confusions',
    'Where the slides are wrong (we recomputed every example) and the pairs of terms students mix up most — with what to write instead.', 20, [
      intro([
        'Nine places in the Term 2 and Term 3 slides contain an error — write the corrected form',
        'Twelve classic confusions lose marks every year',
        'Read this sheet the night before the exam',
        'Each fix links to the lesson that explains it',
      ]),
      table('Slide errors (recomputed)', ['Where', 'Slide says', 'Write instead', 'Lesson'], [
        ['ElGamal figure', 'second ciphertext labelled C₁', 'C₂ = (e₂ʳ × P) mod p', 'M11 · L2'],
        ['Example 9.53', 'x = 4 mod 7', 'x ≡ 4 (mod 6) — exponents mod p − 1', 'M11 · L1'],
        ['SHA-512 Wₜ slide', 'SHR = left shift, zeros on right', 'SHR = right shift, zeros on left', 'M9 · L2'],
        ['SHA-512 round slide', 'Wₜ from a 512-bit block', '1024-bit block', 'M9 · L3'],
        ['Birthday table row 3', '1 − e^(k(k−1)/2N)', '1 − e^(−k(k−1)/2N)', 'M8 · L2'],
        ['DSS signing', '1 ≤ r ≤ q', '1 ≤ r ≤ q − 1', 'M12 · L4'],
        ['DH example', '7¹⁸ mod 35 = 18', '7¹⁸ mod 23 = 18', 'M14 · L1'],
        ['Radix-64 "new"', '101010 = 38 → m (kZmI)', '101010 = 42 → q (kZqI)', 'M17 · L2'],
        ['ServerHello', '"client random number"', 'server random number', 'M18 · L4'],
        ['Kerberos legend', 'two key labels swapped', 'ticket for TGS = AS–TGS key; T in msg 3 = Alice–TGS session key', 'M13 · L3'],
      ]),
      table('Classic confusions', ['Pair', 'How to tell them apart'], [
        ['Confusion vs diffusion', 'Confusion = key ↔ ciphertext (substitution). Diffusion = spread plaintext bits (permutation).'],
        ['Weak vs strong collision', 'Weak: x is given. Strong: any pair. Effort 2ⁿ vs 2^(n/2).'],
        ['MAC vs hash vs signature', 'MAC: key, integrity + auth. Hash: no key. Signature: private key, + non-repudiation.'],
        ['Sender’s vs receiver’s keys', 'Secrecy: receiver’s public key. Signature: sender’s private key.'],
        ['Transport vs tunnel', 'Transport: payload, host-to-host. Tunnel: whole packet + new header, gateway VPN.'],
        ['AH vs ESP', 'AH (51): auth only. ESP (50): auth + encryption.'],
        ['Virus vs worm vs Trojan', 'Virus: host + user. Worm: spreads itself. Trojan: does not replicate.'],
        ['IDS vs IPS vs firewall', 'Firewall blocks by rules; IPS blocks attacks inline; IDS alerts.'],
        ['SSL session vs connection', 'Session: Handshake-made, shareable. Connection: transient, one session.'],
        ['Introducer vs certificate trust', 'Trust in the person vs trust in the signature they made.'],
        ['ECB vs CBC', 'ECB: same block → same output. CBC: chained with IV.'],
        ['DES vs AES decryption', 'DES: same rounds, keys reversed. AES: inverse transformations.'],
      ]),
      card(['kZqI, mod 23, C₂, SHR right, 1024-bit block, minus sign, q − 1, mod 6, server random', 'Secrecy = receiver’s public key; signature = sender’s private key']),
    ], [
      ['The correct Radix-64 output for the slide example is:', ['kZmI', 'kZqI', 'bmV3', 'kZqA'], 1, '42 → q.'],
      ['The DH example result should be computed mod:', ['35', '23', '7', '18'], 1, 'p = 23.'],
      ['SHRⁿ(x) is a:', ['Left shift', 'Right shift', 'Rotation', 'XOR'], 1, 'Zeros enter on the left.'],
      ['AH protocol number is:', ['50', '51', '6', '17'], 1, 'ESP is 50.'],
      ['Strong collision effort for an n-bit hash:', ['2ⁿ', '2^(n/2)', 'n', '2ⁿ⁺¹'], 1, 'Birthday.'],
    ]),
  ...GUESS_PAPERS.map((p, i) => room(`cns-m20-${6 + i}`, 6 + i, `${p.title} (2, 5 and 10 marks)`,
    `A full 100-mark paper in the standard pattern, built from the PYQ counts — ${repeatShare(p).pct}% of its marks come from topics asked in at least 30% of past papers.`, 180,
    paperBlocks(p), guessQuiz(p))),
  room('cns-m20-9', 9, 'Cheat Sheet: Every Formula and Fact on Two Pages',
    'The numbers, formulas, tables and acronyms students forget — grouped by term for the last read.', 20, [
      intro(['Read this the morning of the exam', 'Everything here is explained in the linked modules', 'Formulas first, then facts, then protocol flows', 'Print it or keep it on your phone']),
      md(`### Term 1
- **mod 26** ciphers: additive C = P + k (25 keys) · multiplicative C = Pk (12 keys) · affine C = aP + b (312) · mono 26!
- Inverses mod 26: 3↔9, 5↔21, 7↔15, 11↔19, 17↔23, 25↔25
- Playfair: row → right, column → down, box → swap; I/J together; filler X
- Hill: C = KP, K⁻¹ = det⁻¹·adj mod 26
- Euclid gcd(a, b) = gcd(b, a mod b) · ext. Euclid t = t1 − q·t2
- φ(p) = p − 1 · φ(pq) = (p−1)(q−1) · Fermat aᵖ⁻¹ ≡ 1 · Euler a^φ(n) ≡ 1
- CRT x = Σ aᵢMᵢyᵢ mod M · Miller–Rabin n − 1 = 2ᵏq
- Group CAIN · ring 2 ops + distributive · field + inverses · GF(pⁿ) · AES poly x⁸ + x⁴ + x³ + x + 1
- DES 64/56/16/48 · E 32→48 · S-box 6→4 · PC-1 64→56 · PC-2 56→48 · shifts 1 in rounds 1, 2, 9, 16
- 2DES MITM 2⁵⁷ · 3DES EDE 112/168
- AES 128 block; 128/192/256 → 10/12/14 rounds; 44/52/60 words; Rcon 01 02 04 08 10 20 40 80 1B 36
- Modes: ECB, CBC Cᵢ = E(Pᵢ ⊕ Cᵢ₋₁), CFB, OFB, CTR (parallel)
- RC4 KSA j += S[i] + T[i] · PRGA k = S[S[i] + S[j]]

### Term 2
- 8 attacks: privacy 1–2, authentication 3–6, signature 7, signature + protocol 8
- MAC = C(K, M) · 2^(k−n) keys match · effort min(2ᵏ, 2ⁿ) · HMAC ipad 36 / opad 5C
- Hash effort 2ⁿ / 2ⁿ / 2^(n/2) · birthday 253 / 254 / 23 / 16
- SHA-512: block 1024, word 64, 80 rounds, pad to 896 mod 1024 + 128-bit length; T1 = h + Ch + Σ₁ + W + K, T2 = Σ₀ + Maj
- RSA n = pq, φ = (p−1)(q−1), d = e⁻¹ mod φ, C = Mᵉ, M = Cᵈ
- ElGamal e₂ = e₁ᵈ · C₁ = e₁ʳ · C₂ = P·e₂ʳ · P = C₂·C₁^(p−1−d)
- ECC λ = Δy/Δx or (3x² + a)/2y · x₃ = λ² − x₁ − x₂
- Signatures: RSA S = Mᵈ · ElGamal S₂ mod (p−1) · DSS S₁ = (e₁ʳ mod p) mod q, S₂ = (h + dS₁)r⁻¹ mod q

### Term 3
- Kerberos: AS → TGT, TGS → ticket, server; 6 messages; v5 renewable, any cipher, ASN.1
- DH K = gˣʸ mod p · MITM → STS (certificates + signatures)
- X.509 fields: version, serial, sig alg, issuer, validity, subject, subject PK, IDs, extensions, signature
- Revoke: user key, CA stops, CA key · delta CRL = changes
- Malware: host (trapdoor, logic bomb, Trojan, virus) vs independent (worm, zombie)
- Virus phases: dormant, propagation, triggering, execution
- Firewalls: packet filter, stateful, application gateway, circuit gateway · bastion, DMZ, multi-homed
- IDS: statistical (threshold, profile) vs rule-based (anomaly, penetration identification)
- PGP: sign → ZIP → encrypt (Ks) → radix-64 · key ID = KU mod 2⁶⁴
- S/MIME: enveloped, signed, clear-signed, signed + enveloped
- SSL: record (fragment, compress, MAC, encrypt, header) · CCS 1 byte · alert level + alert · handshake 4 phases · master secret 48 bytes
- IPSec AH 51 (auth) · ESP 50 (auth + privacy) · transport vs tunnel
- SET dual signature E(KRc, H(H(PI) ‖ H(OI)))`),
      card(['Formulas → facts → flows', 'Numbers to remember: 56, 16, 48, 128, 10/12/14, 1024, 80, 48 bytes, 50/51']),
    ], [
      ['AES-192 has how many rounds?', ['10', '12', '14', '16'], 1, '12.'],
      ['HMAC opad byte is:', ['36', '5C', '1B', '63'], 1, 'Outer pad.'],
      ['SSL master secret size:', ['16 bytes', '48 bytes', '64 bytes', '128 bytes'], 1, '3 × 16.'],
      ['Number of rounds in SHA-512:', ['64', '80', '16', '10'], 1, '80.'],
      ['ESP protocol number:', ['50', '51', '23', '80'], 0, '50.'],
    ]),
  room('cns-m20-10', 10, 'The Last 24 Hours, the Exam-Ready Test and Your Certificate',
    'An hour-by-hour plan for the day before, how to write in the exam hall, then the Final Exam-Ready Test, the certificate and sharing it on LinkedIn.', 20, [
      intro([
        'Day before: revise, do not learn new topics',
        'Write each must-do 10-mark answer skeleton once from memory',
        'In the hall: read all questions, pick the ones with diagrams you can draw',
        'After this lesson: take the Final Exam-Ready Test (60 questions, 75 minutes, pass 70%)',
      ]),
      table('Last-day plan', ['Time', 'Do this'], [
        ['Morning (3 h)', 'Must-do list (M20 · L2): write 2-mark answers for every item'],
        ['Afternoon (3 h)', 'Numerical room: redo every type once without looking'],
        ['Evening (2 h)', 'Diagram room: draw all 30 diagrams; re-draw the wrong ones'],
        ['Night (1 h)', 'Traps sheet + cheat sheet; sleep on time'],
        ['Exam morning (30 min)', 'Cheat sheet only; no new topics'],
      ]),
      table('In the exam hall', ['Step', 'Why'], [
        ['Spend 5 minutes choosing questions', 'Pick the ones you can draw and fully solve'],
        ['Section A first, 2–3 lines each', 'Quick marks, builds confidence'],
        ['Numericals: formula, values, steps, boxed answer, check', 'Marks are given for working'],
        ['10-mark answers: heading → definition → diagram → steps → example → limitation', 'Matches the marking scheme'],
        ['Leave 10 minutes to check', 'Catch arithmetic slips'],
      ]),
      md(`### Final Exam-Ready Test → Certificate
1. Finish every lesson and pass every module test (60%).
2. Attempt at least one guess paper on paper under a timer.
3. Take the **Final Exam-Ready Test** (fullscreen, 60 questions, 75 minutes). Pass mark **70%**; retake after 24 hours with fresh questions.
4. Receive your **Certificate of Exam Readiness** — signed, with a QR code and a public verify link.
5. Add it to your LinkedIn profile under *Licenses & certifications* and share a post tagging **TiEEdu** — the course page gives you both buttons and ready-made text.`),
      card(['Revise, don’t learn new', 'Diagram first in long answers', 'Final test: 60 Q, 75 min, 70% → certificate']),
    ], [
      ['The night before the exam you should:', ['Learn a new topic', 'Revise the traps and cheat sheets and sleep', 'Skip revision', 'Do only ⚪ topics'], 1, 'Consolidate.'],
      ['The Final Exam-Ready Test pass mark is:', ['50%', '60%', '70%', '90%'], 2, 'Course setting.'],
      ['A 10-mark answer should start with:', ['The conclusion', 'A heading and definition, then the diagram', 'Only a diagram', 'References'], 1, 'Layout.'],
      ['Retake rule for the final test:', ['Never', 'After 24 hours with fresh questions', 'Immediately', 'After a month'], 1, 'Cooldown.'],
      ['How much time should you leave to check?', ['None', 'About 10 minutes', '2 hours', '1 minute'], 1, 'Catch slips.'],
    ]),
];

const test: TQ[] = [
  ['RSA with p = 7, q = 11, e = 13: d =', ['37', '13', '60', '7'], 0, '13 × 37 = 481 ≡ 1 (mod 60).', 'hard'],
  ['Which pair matches IPSec protocol numbers?', ['AH 50, ESP 51', 'AH 51, ESP 50', 'AH 6, ESP 17', 'Both 50'], 1, 'AH 51, ESP 50.', 'medium'],
  ['A firewall cannot stop:', ['Unauthorised inbound packets', 'Insider attacks', 'Port scans', 'Outbound filtering'], 1, 'Limitation.', 'easy'],
  ['MAC differs from a hash because it:', ['Is longer', 'Uses a secret key', 'Is reversible', 'Gives signatures'], 1, 'Keyed.', 'easy'],
  ['DH with q = 353, α = 3, X_A = 97, X_B = 233 gives K =', ['160', '40', '248', '97'], 0, 'Verified.', 'hard'],
  ['A digital signature provides all EXCEPT:', ['Authentication', 'Integrity', 'Non-repudiation', 'Confidentiality'], 3, 'Needs encryption.', 'easy'],
  ['gcd(24140, 16762) =', ['34', '2', '68', '17'], 0, 'Euclid.', 'medium'],
  ['A worm differs from a virus because it:', ['Needs a host', 'Spreads on its own over networks', 'Never replicates', 'Is a logic bomb'], 1, 'Independent.', 'easy'],
  ['ECB is insecure because:', ['It needs an IV', 'Identical plaintext blocks give identical ciphertext', 'It is slow', 'It is a stream cipher'], 1, 'Patterns leak.', 'easy'],
  ['SHA-512 pads to:', ['448 mod 512', '896 mod 1024', '960 mod 1024', '0 mod 512'], 1, '+128-bit length.', 'medium'],
  ['Kerberos ticket for Bob is encrypted with the key shared by:', ['Alice and Bob', 'TGS and Bob', 'Alice and AS', 'AS and TGS'], 1, 'Only Bob opens it.', 'medium'],
  ['X.509 certificates are signed by:', ['The subject', 'The CA', 'The browser', 'The firewall'], 1, 'Issuer.', 'easy'],
  ['PGP order of operations:', ['Encrypt → sign → zip', 'Sign → zip → encrypt → radix-64', 'Zip → sign → encrypt', 'Radix-64 → encrypt'], 1, 'Standard.', 'medium'],
  ['The SET dual signature hides the card details from:', ['The bank', 'The merchant', 'The customer', 'The CA'], 1, 'Merchant sees PIMD only.', 'medium'],
  ['CRT: x ≡ 1, 2, 3, 4 (mod 5, 7, 9, 11) gives x =', ['1731', '3465', '23', '315'], 0, 'Verified.', 'hard'],
  ['DES S1(011011) =', ['0101', '1101', '0110', '1110'], 0, 'Row 1, column 13.', 'hard'],
  ['Feistel decryption uses:', ['Inverse F', 'Same structure with subkeys reversed', 'A different key length', 'MixColumns'], 1, 'XOR cancels F.', 'medium'],
  ['Statistical anomaly detection sub-types are:', ['Threshold and profile-based', 'Anomaly and penetration identification', 'AH and ESP', 'Session and connection'], 0, 'Slide 142.', 'medium'],
];

export const module20: CourseModule = {
  id: ID,
  course_id: COURSE_ID,
  title: 'Module 20 — PYQ & Exam Room',
  summary: `The PYQ map from ${PYQ_PAPERS} real papers, the must-do list, the numerical and diagram rooms, the traps sheet, three guess papers, the cheat sheet and the last-24-hours plan.`,
  sort_order: 20,
  lessons,
  test: { question_count: 15, passing_percent: 60, retake_cooldown_hours: 0, bank: testBank(ID, test) },
};
