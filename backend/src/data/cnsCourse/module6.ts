// Module 6 — Block Cipher Modes & Stream Ciphers (Term 1). RC4 toy example verified by script.
import { cnsModule } from './helpers';
import { table } from '../nineBlocks';

export const module6 = cnsModule(
  6,
  'Modes of Operation & Stream Ciphers',
  'ECB, CBC, CFB, OFB and CTR with diagrams, error propagation and comparisons, then stream ciphers, RC4 and random number generation.',
  [
    {
      id: 'cns-m6-1',
      title: 'Block Cipher Modes: ECB, CBC, CFB, OFB, CTR',
      summary: 'How a block cipher encrypts long messages: the five NIST modes, their formulas, diagrams, error propagation, parallelism and why ECB is insecure.',
      minutes: 40,
      brief: [
        'ECB: each block alone — same plaintext block → same ciphertext block (insecure for patterns)',
        'CBC: Cᵢ = E(K, Pᵢ ⊕ Cᵢ₋₁), C₀ = IV — most common for bulk data',
        'CFB and OFB turn the block cipher into a stream cipher; CTR encrypts a counter',
        'CTR: parallel, random access, preprocessing possible — used in modern systems',
      ],
      diagram: {
        title: 'CBC mode (encryption and decryption)',
        mermaid: `flowchart LR
  IV["IV"] --> X1(("⊕"))
  P1["P1"] --> X1 --> E1["E(K)"] --> C1["C1"]
  C1 --> X2(("⊕"))
  P2["P2"] --> X2 --> E2["E(K)"] --> C2["C2"]
  C1 -.-> D2["D(K)"]
  C2 -.-> D2 --> Y2(("⊕")) --> PP2["P2 = D(K, C2) ⊕ C1"]
  C1 -.-> Y2`,
        hook: '"XOR before you encrypt (CBC); encrypt before you XOR (CFB, OFB, CTR)." Only ECB and CBC need the decryption function D.',
      },
      points: `### Formulas
| Mode | Encrypt | Decrypt |
|---|---|---|
| **ECB** | Cᵢ = E(K, Pᵢ) | Pᵢ = D(K, Cᵢ) |
| **CBC** | Cᵢ = E(K, Pᵢ ⊕ Cᵢ₋₁), C₀ = IV | Pᵢ = D(K, Cᵢ) ⊕ Cᵢ₋₁ |
| **CFB (s bits)** | Cᵢ = Pᵢ ⊕ MSBₛ(E(K, shift register)) | same key stream ⊕ Cᵢ |
| **OFB** | Oᵢ = E(K, Oᵢ₋₁), Cᵢ = Pᵢ ⊕ Oᵢ | Pᵢ = Cᵢ ⊕ Oᵢ |
| **CTR** | Cᵢ = Pᵢ ⊕ E(K, Counterᵢ) | Pᵢ = Cᵢ ⊕ E(K, Counterᵢ) |

### Key points per mode
1. **ECB** — simple and parallel, but **identical blocks leak** (the "ECB penguin" image); use only for single short values such as a key.
2. **CBC** — hides patterns; **IV must be unpredictable** (fixed IV leaks equal first blocks); encryption is serial, decryption can be parallel.
3. **CFB** — self-synchronising stream mode; no padding.
4. **OFB** — key stream independent of the text → **no error propagation**, but vulnerable to bit-flipping; never reuse the IV.
5. **CTR** — **parallel** encryption and decryption, **random access**, key stream can be **pre-computed**; the counter must never repeat.

### Why some modes use only encryption (PYQ)
CFB, OFB and CTR **XOR the plaintext with E(…)**, so the receiver regenerates the same key stream with **E** and XORs again — D is never needed.`,
      extras: [
        table('Mode comparison (asked as 5 and 10 marks)', ['', 'ECB', 'CBC', 'CFB', 'OFB', 'CTR'], [
          ['Patterns hidden', 'No', 'Yes', 'Yes', 'Yes', 'Yes'],
          ['IV / nonce', 'No', 'IV', 'IV', 'IV (unique)', 'Counter (unique)'],
          ['Parallel encryption', 'Yes', 'No', 'No', 'No (stream can be precomputed)', 'Yes'],
          ['Parallel decryption', 'Yes', 'Yes', 'Yes', 'No', 'Yes'],
          ['1-bit error in Cᵢ affects', 'Pᵢ only', 'Pᵢ (garbled) + 1 bit of Pᵢ₊₁', 'Pᵢ + next few blocks', '1 bit of Pᵢ', '1 bit of Pᵢ'],
          ['Uses D?', 'Yes', 'Yes', 'No', 'No', 'No'],
          ['Typical use', 'Single keys', 'Bulk data', 'Stream data', 'Noisy channels', 'High speed, random access'],
        ]),
      ],
      pyq: [
        { topic: 'Block cipher modes', asked: [
          ['2024', 'Define block cipher. Discuss any two modes of operation with advantages, disadvantages and block diagrams.'],
          ['2021', 'Explain the block modes of operation and why ECB is not a secure mode; highlight its problems.'],
          ['2021', 'Discuss and differentiate between CBC and CFB modes.'],
          ['2020', 'Compare CFB and CTR on parallel processing, preprocessing, error propagation and use as a stream cipher.'],
          ['2019', 'Why is a random IV used in CBC? What goes wrong with a fixed IV?'],
          ['2024', 'State the advantages of counter mode.'],
          ['2017', 'Some modes use only encryption while others use both. Why?'],
        ] },
      ],
      exam: {
        two: ['State two advantages of CTR mode.', 'Encryption and decryption can run in parallel (hardware/software efficiency), any block can be decrypted on its own (random access), and the key stream can be pre-computed. It needs only the encryption function.'],
        five: [
          'Why is ECB insecure? Explain CBC as the fix.',
          '• ECB formula and diagram\n• Same Pᵢ → same Cᵢ; structured data/images leak (penguin)\n• Blocks can be rearranged or replayed\n• CBC formula with IV, diagram\n• Patterns hidden; IV must be unpredictable',
        ],
        ten: [
          'Explain the five block cipher modes with diagrams and compare them.',
          '1. Why modes are needed\n2. Diagram + formula for ECB, CBC, CFB, OFB, CTR\n3. Comparison table (patterns, parallelism, error propagation, IV, D needed, use)\n4. Recommendation: CBC or CTR, never ECB for messages\n\nExaminer gives marks for: five correct diagrams, the error-propagation row, the conclusion.',
        ],
      },
      traps: [
        { mistake: 'Drawing CBC decryption as E(K, …)', fix: 'CBC decryption uses D(K, Cᵢ) and then XORs Cᵢ₋₁.' },
        { mistake: 'Saying OFB errors spread to the next block', fix: 'OFB key stream does not depend on ciphertext — a bit error affects only that bit.' },
        { mistake: 'Reusing a counter or OFB IV', fix: 'Same key stream twice → C1 ⊕ C2 = P1 ⊕ P2 leaks plaintext.' },
      ],
      card: [
        'ECB leaks patterns · CBC: Cᵢ = E(Pᵢ ⊕ Cᵢ₋₁), IV',
        'CFB/OFB/CTR: XOR with E-output → only E needed, no padding',
        'CTR: parallel, random access, precompute; counter never repeats',
        'Error: OFB/CTR 1 bit · CBC Pᵢ + 1 bit of Pᵢ₊₁ · CFB a few blocks',
      ],
      quiz: [
        ['In which mode do identical plaintext blocks give identical ciphertext blocks?', ['ECB', 'CBC', 'CTR', 'OFB'], 0, 'No chaining or IV.'],
        ['CBC encryption formula:', ['Cᵢ = E(K, Pᵢ)', 'Cᵢ = E(K, Pᵢ ⊕ Cᵢ₋₁)', 'Cᵢ = Pᵢ ⊕ E(K, i)', 'Cᵢ = D(K, Pᵢ)'], 1, 'XOR then encrypt.'],
        ['Which mode allows parallel encryption and random access?', ['CBC', 'CFB', 'CTR', 'OFB'], 2, 'Counter blocks are independent.'],
        ['A 1-bit error in OFB ciphertext corrupts:', ['The whole message', '1 bit of plaintext', 'Two blocks', 'The key'], 1, 'No error propagation.'],
        ['Which mode needs the decryption function D?', ['CTR', 'OFB', 'CFB', 'CBC'], 3, 'ECB and CBC use D.'],
      ],
    },
    {
      id: 'cns-m6-2',
      title: 'Stream Ciphers, RC4 and Random Numbers',
      summary: 'Stream cipher design, RC4’s key scheduling and generation with a small worked example, and true vs pseudo-random number generators.',
      minutes: 30,
      brief: [
        'Stream cipher: Cᵢ = Pᵢ ⊕ kᵢ with a key stream from a pseudo-random generator',
        'RC4: variable key (1–256 bytes), state S = 256-byte permutation; KSA then PRGA',
        'Never reuse a key stream; RC4 has biases → banned in TLS (RFC 7465)',
        'TRNG uses physical noise; PRNG is deterministic from a seed — must be unpredictable for crypto',
      ],
      diagram: {
        title: 'RC4 = key scheduling + key stream generation',
        mermaid: `flowchart TB
  K["Key (1–256 bytes)"] --> KSA["KSA: S = 0…255, T = key repeated<br/>j = (j + S[i] + T[i]) mod 256; swap S[i], S[j]"]
  KSA --> PRGA["PRGA: i = i+1; j = j + S[i]; swap<br/>k = S[(S[i] + S[j]) mod 256]"]
  PRGA --> XR(("⊕"))
  P["Plaintext byte"] --> XR
  XR --> C["Ciphertext byte"]`,
        hook: '"Shuffle with the key, then keep swapping and pick." KSA = shuffle S using the key; PRGA = swap two entries, output the entry at their sum.',
      },
      points: `### Stream cipher design
1. Long **period** before the key stream repeats.
2. Key stream should look **random** (balanced 0s/1s, no patterns).
3. Key ≥ **128 bits** against brute force.
4. **Never reuse** key + IV: C₁ ⊕ C₂ = P₁ ⊕ P₂.

### RC4 (Ron Rivest, 1987)
**Key-scheduling algorithm (KSA)**
1. S[i] = i for i = 0 … 255; T[i] = K[i mod keylen].
2. j = 0; for i = 0 … 255: **j = (j + S[i] + T[i]) mod 256**, swap S[i], S[j].

**Pseudo-random generation (PRGA)**
1. i = (i + 1) mod 256; **j = (j + S[i]) mod 256**; swap S[i], S[j].
2. **k = S[(S[i] + S[j]) mod 256]**; output Cᵢ = Pᵢ ⊕ k.

Weaknesses: early output bytes are biased, related-key weakness broke **WEP**; RC4 is prohibited in TLS.

### Random numbers
- **TRNG** — physical entropy (noise, timing); not reproducible, slow.
- **PRNG / PRF** — deterministic algorithm from a seed (e.g. counter-mode block cipher, Blum Blum Shub, ANSI X9.17).
- Crypto needs **unpredictability** (cannot predict the next value from earlier ones), not only uniform statistics.`,
      worked: {
        title: 'Toy RC4 with 3-bit values (S of size 8, key [1, 2, 3, 6])',
        problem: 'Run KSA, generate 4 key-stream values and encrypt P = [1, 2, 2, 2].',
        steps: [
          { title: 'Start', desc: 'S = [0,1,2,3,4,5,6,7], T = [1,2,3,6,1,2,3,6]' },
          { title: 'KSA step i = 0', desc: 'j = (0 + 0 + 1) mod 8 = 1 → swap S[0], S[1] → [1,0,2,3,4,5,6,7] … continue to i = 7' },
          { title: 'After KSA', desc: 'S = [2,3,7,4,6,0,1,5]' },
          { title: 'First PRGA output', desc: 'i = 1, j = 0 + S[1] = 3, swap → [2,4,7,3,6,0,1,5]; t = 4 + 3 = 7 → k = S[7] = 5' },
          { title: 'Key stream', desc: '5, 1, 0, 1' },
          { title: 'Encrypt', desc: '1⊕5 = 4, 2⊕1 = 3, 2⊕0 = 2, 2⊕1 = 3' },
        ],
        solution: 'Ciphertext = [4, 3, 2, 3]. XOR the same key stream again to decrypt. Real RC4 uses 256 entries, but the steps are identical.',
      },
      pyq: [
        { topic: 'RC4 / stream ciphers', asked: [
          ['2025', 'Analyze the RC4 stream cipher in detail: working mechanism, pseudocode and diagram.'],
          ['2022', 'Discuss the stream cipher RC4 in detail.'],
          ['2024', 'Explain the RC4 cipher along with pseudocode.'],
          ['2021', 'Explain the bitwise XOR operation involved in RC4.'],
        ] },
      ],
      exam: {
        two: ['Why must a stream cipher never reuse a key stream?', 'If C₁ = P₁ ⊕ k and C₂ = P₂ ⊕ k, then C₁ ⊕ C₂ = P₁ ⊕ P₂, which removes the key and lets an attacker recover both plaintexts with known patterns.'],
        five: [
          'Explain RC4 with pseudocode.',
          '• State S and temporary vector T\n• KSA pseudocode\n• PRGA pseudocode\n• Encryption = XOR\n• One weakness (biased early bytes, WEP)',
        ],
        ten: [
          'Explain stream ciphers and RC4 in detail with a diagram and an example.',
          '1. Stream cipher structure and design criteria\n2. RC4 diagram (KSA → PRGA → XOR)\n3. KSA and PRGA pseudocode\n4. Small worked example (8-entry S)\n5. Strengths (simple, fast) and weaknesses; TRNG vs PRNG note\n\nExaminer gives marks for: pseudocode, diagram, worked trace, weaknesses.',
        ],
      },
      traps: [
        { mistake: 'Writing RC4 KSA as j = j + S[i] only', fix: 'KSA adds T[i] too: j = (j + S[i] + T[i]) mod 256. PRGA has no T.' },
        { mistake: 'Calling RC4 a block cipher', fix: 'It is a byte-oriented stream cipher.' },
        { mistake: 'Assuming statistically random = secure', fix: 'Crypto PRNGs must be unpredictable, not just balanced.' },
      ],
      card: [
        'Stream: Cᵢ = Pᵢ ⊕ kᵢ; never reuse key stream',
        'RC4 KSA: j = j + S[i] + T[i], swap · PRGA: i++, j += S[i], swap, k = S[S[i]+S[j]]',
        'RC4 weaknesses: biased early bytes, WEP break, banned in TLS',
        'TRNG (physical) vs PRNG (seeded, must be unpredictable)',
      ],
      quiz: [
        ['RC4 is a:', ['Block cipher', 'Stream cipher', 'Hash function', 'Signature scheme'], 1, 'Byte-oriented stream cipher.'],
        ['In RC4 PRGA, the output byte is:', ['S[i]', 'S[j]', 'S[(S[i] + S[j]) mod 256]', 'T[i]'], 2, 'Sum of the swapped entries.'],
        ['Reusing a stream cipher key stream reveals:', ['The key', 'P₁ ⊕ P₂', 'Nothing', 'The IV'], 1, 'The key stream cancels.'],
        ['A TRNG gets randomness from:', ['A seed', 'Physical noise sources', 'SHA-1', 'The user'], 1, 'Entropy sources.'],
        ['RC4 key length can be:', ['Only 128 bits', '1 to 256 bytes', '56 bits', '64 bits'], 1, 'Variable.'],
      ],
    },
  ],
  [
    ['ECB mode is unsuitable for long messages because:', ['It is slow', 'Equal plaintext blocks produce equal ciphertext blocks', 'It needs an IV', 'It cannot be decrypted'], 1, 'Patterns leak.', 'easy'],
    ['CBC decryption formula:', ['Pᵢ = D(K, Cᵢ) ⊕ Cᵢ₋₁', 'Pᵢ = E(K, Cᵢ)', 'Pᵢ = Cᵢ ⊕ E(K, i)', 'Pᵢ = D(K, Cᵢ ⊕ Cᵢ₋₁)'], 0, 'Decrypt then XOR.', 'medium'],
    ['Which modes turn a block cipher into a stream cipher?', ['ECB, CBC', 'CFB, OFB, CTR', 'Only ECB', 'Only CBC'], 1, 'They XOR a key stream.', 'easy'],
    ['A fixed IV in CBC causes:', ['Faster encryption', 'Equal messages to give equal first ciphertext blocks', 'No effect', 'Decryption failure'], 1, 'IV must be unpredictable.', 'medium'],
    ['CTR mode advantage:', ['Error propagation', 'Parallel encryption and random access', 'Needs D', 'Requires padding'], 1, 'Independent counters.', 'easy'],
    ['In CBC, a 1-bit error in Cᵢ affects:', ['Only Pᵢ', 'Pᵢ fully and one bit of Pᵢ₊₁', 'All later blocks', 'Nothing'], 1, 'Pᵢ₊₁ = D(Cᵢ₊₁) ⊕ Cᵢ.', 'hard'],
    ['OFB is preferred on noisy channels because:', ['It is parallel', 'Bit errors do not propagate', 'It needs no key', 'It uses D'], 1, 'Key stream independent of ciphertext.', 'medium'],
    ['CFB, OFB and CTR need only the encryption function because:', ['They encrypt twice', 'Both sides generate the same key stream with E and XOR', 'They use public keys', 'They are hash-based'], 1, 'XOR is its own inverse.', 'medium'],
    ['RC4 KSA update is:', ['j = j + S[i]', 'j = j + S[i] + T[i]', 'j = S[j]', 'j = i'], 1, 'Includes the key vector.', 'hard'],
    ['Which protocol was broken partly due to RC4 weaknesses?', ['SSH', 'WEP', 'IPSec', 'Kerberos'], 1, 'Related-key attacks.', 'medium'],
    ['Stream cipher key stream reuse leaks:', ['K', 'P₁ ⊕ P₂', 'IV', 'Nothing'], 1, 'C₁ ⊕ C₂.', 'easy'],
    ['A cryptographic PRNG must above all be:', ['Fast', 'Unpredictable', 'Short', 'Reversible'], 1, 'Next-bit unpredictability.', 'medium'],
    ['ECB is acceptable for:', ['Long images', 'Encrypting a single short value such as a key', 'Video', 'Database tables'], 1, 'One block, no pattern.', 'medium'],
    ['CTR mode must never:', ['Use AES', 'Repeat a counter value under the same key', 'Run in parallel', 'Precompute'], 1, 'Key stream would repeat.', 'medium'],
    ['How many NIST modes are covered in SP 800-38A?', ['3', '5', '7', '2'], 1, 'ECB, CBC, CFB, OFB, CTR.', 'easy'],
    ['Toy RC4 (S size 8, key [1,2,3,6]) gives first key-stream value:', ['5', '1', '0', '7'], 0, 'Traced in the lesson.', 'hard'],
    ['Padding is NOT needed in:', ['ECB', 'CBC', 'CTR', 'ECB and CBC'], 2, 'Stream-like modes.', 'medium'],
    ['CFB is called self-synchronising because:', ['It uses a counter', 'After an error, the shift register refills with correct ciphertext and decryption recovers', 'It needs no IV', 'It is parallel'], 1, 'Errors clear after a few blocks.', 'hard'],
  ]
);
