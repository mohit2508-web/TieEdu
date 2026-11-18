// Module 8 — Hash Functions & Birthday Attack (Term 2, slides 18–28)
import { cnsModule } from './helpers';
import { table } from '../nineBlocks';

export const module8 = cnsModule(
  8,
  'Hash Functions & Birthday Attack',
  'The four ways a hash authenticates a message, the six requirements (one-way, weak and strong collision resistance), brute-force effort, and the four birthday problems with the birthday attack.',
  [
    {
      id: 'cns-m8-1',
      title: 'Hash Functions: Uses and Requirements',
      summary: 'A hash maps any message to a fixed-size digest. Learn the four authentication configurations (a)–(d), the six requirements and the brute-force effort for each.',
      minutes: 35,
      brief: [
        'H(M): variable-length input → fixed-length digest; no key',
        'Four uses: (a) E(K, M‖H(M)) (b) M‖E(K, H(M)) (c) M‖H(M‖S) (d) E(K, M‖H(M‖S))',
        'Requirements: any size, fixed output, easy to compute, one-way, weak collision resistant, strong collision resistant',
        'Effort for n-bit hash: one-way 2ⁿ, weak 2ⁿ, strong 2^(n/2)',
      ],
      diagram: {
        title: 'Hash use (c): hash of message plus a shared secret S',
        mermaid: `flowchart LR
  M["M"] --> J1["M ‖ S"]
  S["Secret S"] --> J1
  J1 --> H1["H"]
  H1 --> T["send M ‖ H(M‖S)"]
  M --> T
  T --> R["Receiver: H(M ‖ S) again"]
  S2["Secret S"] --> R
  R --> C{"Compare"}`,
        hook: 'Four uses = two that encrypt (a, b) and two that add a secret (c, d). "a" encrypts everything, "b" encrypts only the hash, "c" uses no encryption at all, "d" = c + encryption.',
      },
      points: `### Four ways to use a hash for authentication (slides 18–19)
| | Sent | Gives |
|---|---|---|
| (a) | E(K, [M ‖ H(M)]) | Authentication + confidentiality |
| (b) | M ‖ E(K, H(M)) | Authentication only (less encryption work) |
| (c) | M ‖ H(M ‖ S) | Authentication with no encryption at all (shared secret S) |
| (d) | E(K, [M ‖ H(M ‖ S)]) | (c) + confidentiality |

### Six requirements (slide 20)
1. Applies to a block of **any size**.
2. Produces a **fixed-length** output.
3. H(x) **easy to compute**.
4. **One-way (pre-image resistance)**: given h, infeasible to find x with H(x) = h.
5. **Weak collision resistance (second pre-image)**: given x, infeasible to find y ≠ x with H(y) = H(x).
6. **Strong collision resistance**: infeasible to find **any** pair (x, y), x ≠ y, with H(x) = H(y).

### Brute-force effort for an n-bit hash (slide 22)
- One-way: **2ⁿ** · Weak collision: **2ⁿ** · Strong collision: **2^(n/2)** (birthday attack).
- So a 128-bit hash gives only 64-bit collision security → use ≥ 256-bit digests today.

### Why one-way matters for use (c)
If H were reversible, the attacker could recover S from H(M ‖ S) and forge messages.`,
      worked: {
        title: 'PYQ: 8-bit rotate-and-XOR hash of 10 2F 1B 08',
        problem: 'Start with h = 00. For each byte: rotate h left by 1 bit, then XOR the byte in.',
        steps: [
          { title: 'Byte 10', desc: 'rot(00) = 00; 00 ⊕ 10 = 10' },
          { title: 'Byte 2F', desc: 'rot(10) = 20; 20 ⊕ 2F = 0F' },
          { title: 'Byte 1B', desc: 'rot(0F) = 1E; 1E ⊕ 1B = 05' },
          { title: 'Byte 08', desc: 'rot(05) = 0A; 0A ⊕ 08 = 02' },
          { title: 'Is it pre-image resistant?', desc: 'No. Given h = 02, choose any first three bytes, compute the running value, and pick the last byte = rot(value) ⊕ 02.' },
        ],
        solution: 'Hash = 0x02. It fails the one-way property, which is why real hashes use many rounds of non-linear mixing.',
      },
      pyq: [
        { topic: 'Hash requirements / collision resistance', asked: [
          ['2021', 'Differentiate weak, strong and complete collision resistance. Is the birthday paradox helpful in providing a strong hash?'],
          ['2022', 'What are the requirements of a good hash function?'],
          ['2024', 'Define pre-image resistance and second pre-image resistance.'],
          ['2024', 'What is meant by the one-way property in a hash function?'],
          ['2025', 'Explain the nature of brute-force attacks for hash functions and MACs.'],
          ['2022', 'In what ways can a hash value be secured to provide message authentication?'],
        ] },
      ],
      exam: {
        two: ['Define weak collision resistance.', 'For a given block x, it is computationally infeasible to find y ≠ x with H(y) = H(x). Brute-force effort ≈ 2ⁿ for an n-bit hash.'],
        five: [
          'List the requirements of a cryptographic hash function.',
          '• Six requirements with one line each\n• Effort table: 2ⁿ, 2ⁿ, 2^(n/2)\n• Example: SHA-256 → 128-bit collision security',
        ],
        ten: [
          'Explain the different ways a hash code can be used for message authentication, with diagrams.',
          '1. Definition of H(M)\n2. Diagrams (a), (b), (c), (d) with what each gives\n3. Why (c) needs the one-way property\n4. Requirements list\n5. Brute-force effort and the birthday bound\n\nExaminer gives marks for: four diagrams, requirements, effort numbers.',
        ],
      },
      traps: [
        { mistake: 'Saying strong collision resistance needs 2ⁿ work', fix: 'Birthday attack: 2^(n/2).' },
        { mistake: 'Confusing weak and strong collision', fix: 'Weak: x is given. Strong: attacker picks both x and y.' },
        { mistake: 'Calling a hash "encryption"', fix: 'A hash has no key and cannot be reversed.' },
      ],
      card: [
        'Uses: (a) E(K,M‖H) (b) M‖E(K,H) (c) M‖H(M‖S) (d) E(K,M‖H(M‖S))',
        'One-way · weak collision (x given) · strong collision (any pair)',
        'Effort: 2ⁿ · 2ⁿ · 2^(n/2)',
        'Rotate-XOR hash of 10 2F 1B 08 = 02 — not one-way',
      ],
      quiz: [
        ['Which use authenticates without any encryption?', ['(a)', '(b)', '(c)', '(d)'], 2, 'M ‖ H(M ‖ S).'],
        ['Strong collision resistance means:', ['Given h, find x', 'Given x, find y', 'Infeasible to find any pair with equal hashes', 'Hash is fast'], 2, 'Any pair.'],
        ['Brute force to find a collision in a 128-bit hash needs about:', ['2¹²⁸', '2⁶⁴', '2³²', '2²⁵⁶'], 1, '2^(n/2).'],
        ['Pre-image resistance is the same as:', ['One-way property', 'Strong collision', 'Avalanche', 'Compression'], 0, 'Given h, find x.'],
        ['Use (b) M ‖ E(K, H(M)) gives:', ['Confidentiality', 'Authentication', 'Both', 'Neither'], 1, 'Message is in clear.'],
      ],
    },
    {
      id: 'cns-m8-2',
      title: 'Birthday Problems and the Birthday Attack',
      summary: 'The four birthday problems, their formulas and values for N = 365 (253, 254, 23, 16), and how the birthday attack forges signed hashes.',
      minutes: 30,
      brief: [
        'Problem 3 (birthday paradox): 23 people → P ≥ ½ that two share a birthday',
        'General: k ≈ 1.18 √N for a collision among k values of N possibilities',
        'Hash with n bits: N = 2ⁿ → collision after ≈ 2^(n/2) tries',
        'Birthday attack (Yuval): make 2^(n/2) variants of a good and a bad message, find a pair with equal hash',
      ],
      diagram: {
        title: 'Four birthday problems',
        mermaid: `flowchart TB
  B["Birthday problems (N values)"] --> P1["1. Someone equals a PREDEFINED value<br/>k ≈ 0.69 N → 253"]
  B --> P2["2. Someone equals a CHOSEN member<br/>k ≈ 0.69 N + 1 → 254"]
  B --> P3["3. ANY two equal (birthday paradox)<br/>k ≈ 1.18 √N → 23"]
  B --> P4["4. Match BETWEEN two sets of k<br/>k ≈ 0.83 √N → 16"]`,
        hook: '"Fixed target = linear (0.69N); any pair = square root (1.18√N)." That square root is why collisions are cheap.',
      },
      points: `### The four problems (slides 25–28)
| # | Question | Probability | k at P = ½ | N = 365 |
|---|---|---|---|---|
| 1 | Someone has a **predefined** birthday | P ≈ 1 − e^(−k/N) | 0.69 N | 253 |
| 2 | Someone matches a **selected student** | P ≈ 1 − e^(−(k−1)/N) | 0.69 N + 1 | 254 |
| 3 | **Any two** share a birthday | P ≈ 1 − e^(−k(k−1)/2N) | 1.18 √N | **23** |
| 4 | Someone in class A matches someone in class B | P ≈ 1 − e^(−k²/N) | 0.83 √N | 16 |

(The slide prints row 3 as 1 − e^(k(k−1)/2N); the minus sign is missing — the exponent is negative.)

### Mapping to hashes
- Problem 1 ↔ **pre-image** attack (2ⁿ).
- Problem 2 ↔ **second pre-image** (2ⁿ).
- Problem 3 ↔ **collision** (2^(n/2)).
- Problem 4 ↔ **two-set collision**, used in the Yuval attack.

### Birthday attack on a signed hash (Yuval)
1. Attacker writes a **legitimate** message and a **fraudulent** one.
2. Makes 2^(n/2) **variations** of each (extra spaces, synonyms) without changing the meaning.
3. Finds one legitimate variant and one fraudulent variant with the **same hash**.
4. Gets the victim to sign the legitimate one; the signature is also valid for the fraudulent one.
- Defence: longer hashes (n ≥ 256), signer adds a random value before signing.`,
      worked: {
        title: 'How long must a hash be to resist the birthday attack at 2¹²⁸ work?',
        problem: 'The attacker can afford 2¹²⁸ hash computations.',
        steps: [
          { title: 'Collision cost', desc: '≈ 2^(n/2)' },
          { title: 'Set equal', desc: '2^(n/2) ≥ 2¹²⁸ → n/2 ≥ 128 → n ≥ 256' },
          { title: 'Check with N = 2⁶⁴ (a 64-bit hash)', desc: 'k ≈ 1.18 × 2³² ≈ 5 × 10⁹ messages → easy today' },
        ],
        solution: 'Use at least a 256-bit hash (SHA-256 / SHA-512) for 128-bit collision security.',
      },
      pyq: [
        { topic: 'Birthday attack', asked: [
          ['2024', 'Explain birthday attack.'],
          ['2026', 'What is a hash function? Explain the birthday attack with an example.'],
          ['2020', 'State the birthday problem.'],
          ['2025', 'What is a birthday attack?'],
        ] },
      ],
      exam: {
        two: ['What is the birthday paradox?', 'Among only 23 people, the probability that two share a birthday exceeds ½, because the number of pairs grows as k²/2. In general a collision among N values appears after about 1.18√N samples.'],
        five: [
          'Explain the birthday attack on hash functions.',
          '• Birthday paradox and k ≈ 1.18√N\n• Applied to n-bit hash: 2^(n/2)\n• Yuval steps (good/bad variants, match, signature reuse)\n• Countermeasure: longer digest',
        ],
        ten: [
          'Explain the four birthday problems and their significance for hash functions.',
          '1. Table of four problems with formulas and k values (253, 254, 23, 16)\n2. Derivation idea for problem 3\n3. Mapping to pre-image / second pre-image / collision\n4. Birthday attack on signatures\n5. Digest length recommendation\n\nExaminer gives marks for: the table, the mapping, the attack steps.',
        ],
      },
      traps: [
        { mistake: 'Answering 183 (= 365/2) for the birthday paradox', fix: 'Any pair can match, so it is 23 (≈ 1.18√365).' },
        { mistake: 'Copying the slide formula without the minus sign', fix: 'P ≈ 1 − e^(−k(k−1)/2N).' },
        { mistake: 'Thinking a 128-bit hash gives 128-bit collision security', fix: 'Only 64 bits.' },
      ],
      card: [
        'Predefined 0.69N (253) · chosen member 0.69N+1 (254) · any pair 1.18√N (23) · two sets 0.83√N (16)',
        'P3 = 1 − e^(−k(k−1)/2N) (slide misses the minus)',
        'n-bit hash collision ≈ 2^(n/2) → need n ≥ 256',
        'Yuval: 2^(n/2) good + bad variants → matching hash → reuse signature',
      ],
      quiz: [
        ['Minimum class size for P ≥ ½ that two share a birthday:', ['183', '23', '253', '16'], 1, 'Birthday paradox.'],
        ['Collision search on an n-bit hash needs about:', ['2ⁿ', '2^(n/2)', 'n²', '2ⁿ⁻¹'], 1, 'Birthday bound.'],
        ['Problem 1 (predefined value) for N = 365 needs about:', ['23', '253', '16', '365'], 1, '0.69N.'],
        ['The Yuval attack targets:', ['Symmetric keys', 'Digital signatures on hashes', 'Firewalls', 'Random numbers'], 1, 'Same hash → same signature.'],
        ['Problem 4 (match between two classes) for N = 365:', ['16', '23', '253', '254'], 0, '0.83√N.'],
      ],
    },
  ],
  [
    ['A hash function takes:', ['A key and a message', 'Only a message', 'Only a key', 'Two messages'], 1, 'No key.', 'easy'],
    ['M ‖ H(M ‖ S) requires the hash to be:', ['Reversible', 'One-way', 'Short', 'Keyed with RSA'], 1, 'Otherwise S leaks.', 'medium'],
    ['Weak collision resistance: given x, it is hard to find', ['Any pair', 'y ≠ x with H(y) = H(x)', 'H(x)', 'The key'], 1, 'Second pre-image.', 'easy'],
    ['Strong collision effort for SHA-256 is about:', ['2²⁵⁶', '2¹²⁸', '2⁶⁴', '2³²'], 1, 'Half the bits.', 'medium'],
    ['Which use provides confidentiality as well?', ['(b)', '(c)', '(a) and (d)', 'None'], 2, 'Both encrypt the message.', 'medium'],
    ['The birthday paradox answer for N = 365 is:', ['23', '183', '253', '365'], 0, '1.18√365 ≈ 22.5.', 'easy'],
    ['k ≈ 1.18 √N corresponds to birthday problem:', ['1', '2', '3', '4'], 2, 'Any two match.', 'medium'],
    ['A collision in a 64-bit hash needs about:', ['2⁶⁴', '2³²', '2¹⁶', '2⁸'], 1, '2^(n/2).', 'easy'],
    ['Pre-image attack corresponds to birthday problem:', ['1', '2', '3', '4'], 0, 'Predefined value.', 'hard'],
    ['To resist collision attacks costing 2¹²⁸, the hash length should be:', ['128 bits', '160 bits', '256 bits', '64 bits'], 2, 'n/2 ≥ 128.', 'medium'],
    ['The 8-bit rotate-XOR hash of 10 2F 1B 08 is:', ['02', '05', '0F', '10'], 0, 'Worked example.', 'hard'],
    ['A defence against the Yuval birthday attack is:', ['Shorter hash', 'Signer adds a random value before signing, and long digests', 'Using ECB', 'Removing the key'], 1, 'Changes the hash unpredictably.', 'hard'],
    ['Which is NOT a hash requirement?', ['Fixed-length output', 'Easy to compute', 'Reversible', 'Collision resistant'], 2, 'Must be one-way.', 'easy'],
    ['Problem 2 for N = 365 gives:', ['253', '254', '23', '16'], 1, '0.69N + 1.', 'medium'],
    ['Use (b) M ‖ E(K, H(M)) is attractive because:', ['It hides M', 'Only the short hash is encrypted, saving work', 'It needs no key', 'It gives signatures'], 1, 'Less encryption.', 'medium'],
    ['Brute-force effort for one-way property of n-bit hash:', ['2^(n/2)', '2ⁿ', 'n', '2²ⁿ'], 1, 'Slide 22.', 'easy'],
    ['The slide formula for problem 3 is missing:', ['A square root', 'A minus sign in the exponent', 'The value 365', 'Nothing'], 1, '1 − e^(−k(k−1)/2N).', 'hard'],
    ['Hash functions provide authentication only when:', ['Used alone', 'The digest is protected by a key, secret or encryption', 'They are short', 'They are reversible'], 1, 'Otherwise anyone can recompute.', 'medium'],
  ]
);
