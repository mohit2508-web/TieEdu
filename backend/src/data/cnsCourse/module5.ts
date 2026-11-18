// Module 5 — AES (Term 1). S-box, MixColumns and Rcon values verified by script.
import { cnsModule } from './helpers';
import { table } from '../nineBlocks';

export const module5 = cnsModule(
  5,
  'AES (Advanced Encryption Standard)',
  'AES structure and rounds, the four transformations with worked byte examples, key expansion, and the DES vs AES comparison asked in almost every paper.',
  [
    {
      id: 'cns-m5-1',
      title: 'AES Structure and Rounds',
      summary: 'Block 128 bits, keys 128/192/256 → 10/12/14 rounds, the 4×4 state, and what happens in each round — including what the last round skips.',
      minutes: 30,
      brief: [
        'AES (Rijndael) = NIST standard 2001; block 128 bits; keys 128 / 192 / 256 bits',
        'Rounds: 10 / 12 / 14; data held as a 4 × 4 byte matrix called the state',
        'Each round: SubBytes → ShiftRows → MixColumns → AddRoundKey',
        'Before round 1: AddRoundKey only. Last round: no MixColumns',
      ],
      diagram: {
        title: 'AES-128 encryption',
        mermaid: `flowchart TB
  P["Plaintext 128 bits → 4×4 state"] --> A0["AddRoundKey (w0–w3)"]
  A0 --> R["Rounds 1–9:<br/>SubBytes → ShiftRows → MixColumns → AddRoundKey"]
  R --> L["Round 10:<br/>SubBytes → ShiftRows → AddRoundKey<br/>(no MixColumns)"]
  L --> C["Ciphertext 128 bits"]
  K["128-bit key → key expansion<br/>44 words w0 … w43"] -.-> A0
  K -.-> R
  K -.-> L`,
        hook: '"Sub, Shift, Mix, Add" — 9 full rounds, then a last round that "forgets to Mix". Keys: 128/192/256 → rounds 10/12/14 (add 2 rounds per 64 key bits).',
      },
      points: `### Parameters
| Key | Rounds | Expanded key |
|---|---|---|
| 128 bits | 10 | 44 words (176 bytes) |
| 192 bits | 12 | 52 words |
| 256 bits | 14 | 60 words |

### Structure
1. 16-byte input → **state** (column by column into a 4 × 4 matrix).
2. **Initial AddRoundKey** with the first 4 words of the key.
3. **Rounds 1 … N−1**: SubBytes, ShiftRows, MixColumns, AddRoundKey.
4. **Final round**: SubBytes, ShiftRows, AddRoundKey — **MixColumns is skipped** so encryption and decryption have the same shape.
5. Only **AddRoundKey** uses the key; the other three give confusion and diffusion.

### Design features (5-mark list)
- Not Feistel — the **whole state** is processed every round.
- All operations are **byte-oriented** → fast in software and hardware.
- Decryption uses the **inverse** transformations (InvSubBytes, InvShiftRows, InvMixColumns).
- NIST evaluation criteria: **security, cost (speed, memory), algorithm and implementation characteristics** (flexibility, simplicity).`,
      pyq: [
        { topic: 'AES: structure and round transformations', asked: [
          ['2023', 'What do you mean by AES? Diagrammatically illustrate the structure of AES and describe the encryption steps with example.'],
          ['2020', 'List all the transformations in a typical AES round with a brief description. Which one is skipped in the last round?'],
          ['2025', 'What are the four main stages in each round of AES?'],
          ['2024', 'List the evaluation criteria defined by NIST for AES.'],
        ] },
      ],
      exam: {
        two: ['Which AES transformation is skipped in the last round, and why?', 'MixColumns. Omitting it makes the decryption structure mirror encryption (it is linear and would add nothing after the last round key is applied).'],
        five: [
          'Describe the overall structure of AES.',
          '• Parameters table (10/12/14 rounds)\n• State as 4 × 4 bytes\n• Initial AddRoundKey, full rounds, final round without MixColumns\n• Key expansion feeds every AddRoundKey\n• Not a Feistel cipher',
        ],
        ten: [
          'Explain AES encryption and decryption in detail with a diagram.',
          '1. History and parameters\n2. Encryption diagram (initial key add, 9 rounds, final round)\n3. One line on each transformation (details next lesson)\n4. Key expansion summary\n5. Decryption with inverse transformations and reversed round keys\n6. Strengths: no practical attack, fast, flexible key sizes\n\nExaminer gives marks for: the diagram, all four transformations, the last-round rule, decryption.',
        ],
      },
      traps: [
        { mistake: 'Writing 16 rounds for AES', fix: '10, 12 or 14 rounds depending on the key; 16 is DES.' },
        { mistake: 'Saying AES block size changes with the key', fix: 'The block is always 128 bits; only the key and rounds change.' },
        { mistake: 'Forgetting the initial AddRoundKey', fix: 'AES starts with AddRoundKey before round 1.' },
      ],
      card: [
        'AES block 128; keys 128/192/256 → rounds 10/12/14',
        'Round = SubBytes, ShiftRows, MixColumns, AddRoundKey',
        'Start: AddRoundKey · last round: no MixColumns',
        'Not Feistel; decryption uses inverse transforms',
      ],
      quiz: [
        ['AES-256 has how many rounds?', ['10', '12', '14', '16'], 2, '14 rounds.'],
        ['The AES block size is:', ['64 bits', '128 bits', '192 bits', 'Depends on the key'], 1, 'Always 128.'],
        ['Which step uses the key?', ['SubBytes', 'ShiftRows', 'MixColumns', 'AddRoundKey'], 3, 'Only AddRoundKey.'],
        ['The last AES round omits:', ['SubBytes', 'ShiftRows', 'MixColumns', 'AddRoundKey'], 2, 'MixColumns.'],
        ['AES state is arranged as:', ['8 × 8 bits', '4 × 4 bytes', '2 × 64 bits', '16 × 8 words'], 1, '16 bytes.'],
      ],
    },
    {
      id: 'cns-m5-2',
      title: 'AES Transformations: SubBytes, ShiftRows, MixColumns, AddRoundKey',
      summary: 'Each transformation explained on real bytes: S-box lookup, row shifts, the MixColumns matrix in GF(2⁸), and the XOR with the round key.',
      minutes: 40,
      brief: [
        'SubBytes: each byte → S-box (inverse in GF(2⁸) + affine transform); S(53) = ED',
        'ShiftRows: row r shifts left by r bytes (0, 1, 2, 3)',
        'MixColumns: each column × fixed matrix [02 03 01 01] in GF(2⁸)',
        'AddRoundKey: state ⊕ round key (128 bits)',
      ],
      diagram: {
        title: 'One AES round on the state',
        mermaid: `flowchart LR
  S0["State (16 bytes)"] --> SB["SubBytes<br/>byte → S-box<br/>(confusion)"]
  SB --> SR["ShiftRows<br/>row r ← r bytes<br/>(diffusion across columns)"]
  SR --> MC["MixColumns<br/>column × matrix<br/>(diffusion inside column)"]
  MC --> AK["AddRoundKey<br/>⊕ round key"]
  AK --> S1["New state"]`,
        hook: 'Sub = Substitute bytes · Shift = slide rows (0,1,2,3) · Mix = multiply columns · Add = XOR the key. Only SubBytes is non-linear; only AddRoundKey touches the key.',
      },
      points: `### 1. SubBytes (byte substitution)
1. Each byte xy → row x, column y of the 16 × 16 **S-box**.
2. S-box is built by math, not chosen at random: **multiplicative inverse in GF(2⁸)** then an **affine transformation** (+ 63).
3. Example: **{53} → {ED}** (inverse of 53 is CA, affine gives ED). {00} → {63}.
4. Purpose: **confusion**, the only non-linear step. Differs from DES: one S-box, 8 → 8 bits, algebraically defined.

### 2. ShiftRows
- Row 0 unchanged, row 1 ← 1 byte, row 2 ← 2 bytes, row 3 ← 3 bytes (cyclic).
- Purpose: bytes of one column spread into four columns → **diffusion**.

### 3. MixColumns
- Each column multiplied in GF(2⁸) by
  | 02 03 01 01 |
  | 01 02 03 01 |
  | 01 01 02 03 |
  | 03 01 01 02 |
- Multiply by 02 = shift left, XOR 1B if the top bit was 1. Multiply by 03 = (×02) ⊕ itself. Add = XOR.
- Purpose: every output byte depends on all four input bytes → **diffusion**.

### 4. AddRoundKey
- State ⊕ 128-bit round key, column by column. Its own inverse.

### Decryption
InvShiftRows (right shifts) → InvSubBytes → AddRoundKey → InvMixColumns (matrix 0E 0B 0D 09).`,
      extras: [
        table('Which transformations change byte contents? (PYQ)', ['Transformation', 'Changes byte values?', 'Changes byte positions?'], [
          ['SubBytes', 'Yes', 'No'],
          ['ShiftRows', 'No', 'Yes'],
          ['MixColumns', 'Yes', 'No'],
          ['AddRoundKey', 'Yes', 'No'],
        ]),
      ],
      worked: {
        title: 'MixColumns on the column [db, 13, 53, 45] (FIPS test vector)',
        problem: 'Compute the first output byte, then state all four.',
        steps: [
          { title: '02·db', desc: 'db = 1101 1011; shift left → 1011 0110 (b6); top bit was 1 → ⊕ 1b = ad' },
          { title: '03·13', desc: '02·13 = 26; 03·13 = 26 ⊕ 13 = 35' },
          { title: '01·53 and 01·45', desc: '53 and 45 (unchanged)' },
          { title: 'Add (XOR) all four', desc: 'ad ⊕ 35 = 98; 98 ⊕ 53 = cb; cb ⊕ 45 = 8e' },
          { title: 'All rows', desc: 'Doing rows 2–4 the same way gives 4d, a1, bc' },
        ],
        solution: 'MixColumns([db, 13, 53, 45]) = [8e, 4d, a1, bc]. SubBytes check: S(53) = ED, S(00) = 63, S(19) = D4.',
      },
      pyq: [
        { topic: 'AES: structure and round transformations', asked: [
          ['2021', 'Explain with sample data the four transformations in AES.'],
          ['2024', 'Which of the transformations of AES change the content of bytes and which do not?'],
          ['2022', 'Discuss the design of the S-box of AES. How does it differ from the S-boxes of DES?'],
          ['2024', 'Explain AES encryption and decryption in detail. Compare the substitution method in DES and AES.'],
        ] },
      ],
      exam: {
        two: ['How is the AES S-box constructed?', 'Each byte is replaced by its multiplicative inverse in GF(2⁸) (00 maps to 00), then an affine transformation over GF(2) is applied with the constant 63. Example: 53 → ED.'],
        five: [
          'Explain the MixColumns transformation with an example.',
          '• Fixed matrix (02 03 01 01 rotated)\n• GF(2⁸) rules: ×02 = shift + conditional ⊕1b; ×03 = ×02 ⊕ x; + = XOR\n• Worked first byte db,13,53,45 → 8e\n• Purpose: diffusion within a column\n• Inverse matrix 0E 0B 0D 09',
        ],
        ten: [
          'Explain the four AES transformations with examples and compare the AES and DES S-boxes.',
          '1. SubBytes with construction and example 53 → ED\n2. ShiftRows with a 4×4 before/after picture\n3. MixColumns matrix and the db… → 8e example\n4. AddRoundKey XOR\n5. Table: AES S-box (1, 8→8, algebraic, invertible) vs DES S-boxes (8, 6→4, fixed tables, not invertible)\n\nExaminer gives marks for: an example for each step, the comparison table.',
        ],
      },
      traps: [
        { mistake: 'Adding bytes normally in MixColumns', fix: 'Addition in GF(2⁸) is XOR, and ×02 needs the conditional XOR with 1B.' },
        { mistake: 'Shifting row 1 by 0', fix: 'Row index = shift amount: rows 0, 1, 2, 3 shift by 0, 1, 2, 3.' },
        { mistake: 'Saying ShiftRows changes byte values', fix: 'It only moves bytes.' },
      ],
      card: [
        'SubBytes: GF(2⁸) inverse + affine (63); S(53)=ED, S(00)=63',
        'ShiftRows: row r left by r',
        'MixColumns: [02 03 01 01] matrix; ×02 = shift ⊕ 1B; [db,13,53,45] → [8e,4d,a1,bc]',
        'AddRoundKey: XOR — only key step',
        'Values change: Sub, Mix, Add; positions change: Shift',
      ],
      quiz: [
        ['In ShiftRows, row 2 is shifted left by:', ['0 bytes', '1 byte', '2 bytes', '3 bytes'], 2, 'Row r by r.'],
        ['02 · db in GF(2⁸) =', ['b6', 'ad', '1b', 'db'], 1, 'b6 ⊕ 1b = ad (top bit was set).'],
        ['Which AES step is non-linear?', ['SubBytes', 'ShiftRows', 'MixColumns', 'AddRoundKey'], 0, 'The S-box.'],
        ['The AES S-box maps 53 to:', ['CA', 'ED', '63', 'D4'], 1, 'Standard example.'],
        ['ShiftRows changes:', ['Byte values', 'Byte positions only', 'The key', 'Nothing'], 1, 'It only moves bytes.'],
      ],
    },
    {
      id: 'cns-m5-3',
      title: 'AES Key Expansion and DES vs AES',
      summary: 'From 4 key words to 44 with RotWord, SubWord and Rcon (and 52/60 words for AES-192/256), then the comparison table for DES vs AES.',
      minutes: 30,
      brief: [
        'AES-128 expands 4 words (16 bytes) to 44 words w0 … w43 → 11 round keys',
        'w[i] = w[i−4] ⊕ w[i−1], except every 4th word: w[i] = w[i−4] ⊕ SubWord(RotWord(w[i−1])) ⊕ Rcon',
        'Rcon = 01 02 04 08 10 20 40 80 1B 36',
        'AES-192: 52 words, steps of 6; AES-256: 60 words with an extra SubWord',
      ],
      diagram: {
        title: 'AES-128 key expansion — one step of 4 words',
        mermaid: `flowchart LR
  W3["w(i−1)"] --> RW["RotWord<br/>1-byte left rotate"]
  RW --> SW["SubWord<br/>S-box each byte"]
  SW --> X1(("⊕ Rcon"))
  X1 --> T["temp"]
  W0["w(i−4)"] --> X2(("⊕"))
  T --> X2
  X2 --> WI["w(i), i multiple of 4"]
  WI --> N["w(i+1) = w(i−3) ⊕ w(i), etc."]`,
        hook: '"Rot, Sub, Rcon" only on the first word of each group of four; the other three are a simple XOR chain.',
      },
      points: `### AES-128 key expansion
1. The 16-byte key fills **w0, w1, w2, w3**.
2. For i = 4 … 43:
   - **i mod 4 ≠ 0**: w[i] = w[i−4] ⊕ w[i−1]
   - **i mod 4 = 0**: temp = **SubWord(RotWord(w[i−1])) ⊕ Rcon[i/4]**, w[i] = w[i−4] ⊕ temp
3. RotWord: [a0 a1 a2 a3] → [a1 a2 a3 a0]. SubWord: S-box on each byte.
4. **Rcon[j] = (RC[j], 00, 00, 00)**, RC = 01, 02, 04, 08, 10, 20, 40, 80, 1B, 36 (each = previous × 02 in GF(2⁸)).
5. Round key r = w[4r] … w[4r+3].

### AES-192 and AES-256 (PYQ: AES-192 key generation)
- **AES-192**: 6 key words, 52 words in total, the special step is applied when **i mod 6 = 0**.
- **AES-256**: 8 key words, 60 words; when i mod 8 = 4 an extra **SubWord** (no rotate, no Rcon) is applied.

### Why it is designed this way
- Rcon removes symmetry between rounds; SubWord adds non-linearity; knowing part of the key does not give the rest easily.`,
      extras: [
        table('DES vs AES (the comparison asked in many papers)', ['Point', 'DES', 'AES'], [
          ['Year / body', '1977, NBS (NIST)', '2001, NIST (Rijndael)'],
          ['Block', '64 bits', '128 bits'],
          ['Key', '56 bits', '128 / 192 / 256 bits'],
          ['Rounds', '16', '10 / 12 / 14'],
          ['Structure', 'Feistel', 'Substitution–permutation network'],
          ['S-boxes', '8, 6→4 bits, fixed tables', '1, 8→8 bits, GF(2⁸) inverse + affine'],
          ['Decryption', 'Same structure, keys reversed', 'Inverse transformations'],
          ['Security today', 'Broken by brute force', 'No practical attack'],
          ['Speed', 'Slow in software', 'Fast in software and hardware'],
        ]),
      ],
      pyq: [
        { topic: 'AES key expansion', asked: [
          ['2021', 'Explain the AES-192 round key generation process with a neat diagram.'],
          ['2024', 'Elaborate the key expansion process of AES with a neat diagram.'],
        ] },
        { topic: 'DES vs AES', asked: [
          ['2025', 'Differentiate between AES and DES with suitable points.'],
          ['2022', 'For each element of DES (XOR of subkey with F input, F function, permutation P, swapping halves), give the comparable element in AES or say why it is not needed.'],
          ['2019', 'AES has a larger block size than DES. Is this an advantage or disadvantage? Discuss brute force on AES.'],
        ] },
      ],
      exam: {
        two: ['What is Rcon in AES key expansion?', 'A round constant word (RC[j], 0, 0, 0) XORed into the first word of each round key; RC = 01, 02, 04, …, 80, 1B, 36. It makes every round key different and breaks symmetry.'],
        five: [
          'Compare DES and AES.',
          '• Use the 9-row table (block, key, rounds, structure, S-boxes, decryption, security, speed)\n• One line conclusion: AES replaced DES/3DES',
        ],
        ten: [
          'Explain AES key expansion with a diagram and compare DES and AES.',
          '1. Words, w0–w3 from the key\n2. Rule for i mod 4 ≠ 0 and = 0, with the g() diagram (RotWord, SubWord, Rcon)\n3. Rcon list\n4. AES-192/256 differences\n5. DES vs AES table\n\nExaminer gives marks for: the g() diagram, both rules, Rcon, the comparison table.',
        ],
      },
      traps: [
        { mistake: 'Applying RotWord/SubWord to every word', fix: 'Only when i is a multiple of 4 (6 for AES-192).' },
        { mistake: 'Writing Rcon as 1, 2, 3, 4 …', fix: 'Each value doubles in GF(2⁸): … 80, then 1B, 36.' },
        { mistake: 'Saying AES-128 produces 40 words', fix: '11 round keys × 4 = 44 words.' },
      ],
      card: [
        'AES-128: 44 words, 11 round keys; 192: 52; 256: 60',
        'i mod 4 = 0: w[i] = w[i−4] ⊕ SubWord(RotWord(w[i−1])) ⊕ Rcon',
        'Rcon: 01 02 04 08 10 20 40 80 1B 36',
        'DES 64/56/16 Feistel vs AES 128/128-256/10-14 SPN',
      ],
      quiz: [
        ['AES-128 key expansion produces:', ['40 words', '44 words', '52 words', '60 words'], 1, '11 × 4.'],
        ['RotWord([a0, a1, a2, a3]) =', ['[a3, a0, a1, a2]', '[a1, a2, a3, a0]', '[a0, a1, a2, a3]', '[a2, a3, a0, a1]'], 1, 'One-byte left rotation.'],
        ['The 9th Rcon value (after 80) is:', ['00', '1B', '36', '100'], 1, '80 × 02 = 100 → ⊕ 11B = 1B.'],
        ['DES uses which structure?', ['SPN', 'Feistel', 'Sponge', 'Merkle–Damgård'], 1, 'AES uses SPN.'],
        ['AES-192 key expansion produces:', ['44 words', '52 words', '60 words', '48 words'], 1, '13 round keys × 4.'],
      ],
    },
  ],
  [
    ['AES-128 performs how many rounds?', ['10', '12', '14', '16'], 0, '10 rounds.', 'easy'],
    ['The AES state is:', ['A 4 × 4 matrix of bytes', 'Two 64-bit halves', '8 S-boxes', 'A 56-bit word'], 0, '16 bytes.', 'easy'],
    ['Which step provides confusion in AES?', ['ShiftRows', 'SubBytes', 'MixColumns', 'Key expansion'], 1, 'Non-linear S-box.', 'easy'],
    ['MixColumns is skipped in:', ['The first round', 'The last round', 'Every even round', 'Decryption only'], 1, 'Final round.', 'easy'],
    ['03 · 13 in GF(2⁸) =', ['26', '35', '39', '13'], 1, '26 ⊕ 13.', 'hard'],
    ['MixColumns([db,13,53,45]) first byte =', ['8e', '4d', 'a1', 'db'], 0, 'FIPS test vector.', 'hard'],
    ['ShiftRows on row 3 shifts left by:', ['1', '2', '3', '4'], 2, 'Row r by r.', 'easy'],
    ['The AES S-box uses the multiplicative inverse in:', ['Z₂₆', 'GF(2⁸)', 'GF(5)', 'Z₂₅₆ ordinary'], 1, 'Then an affine map.', 'medium'],
    ['Rcon values are generated by:', ['Adding 1', 'Repeated ×02 in GF(2⁸)', 'Random numbers', 'SHA-1'], 1, '01, 02, 04 …', 'medium'],
    ['AES differs from DES because AES:', ['Is a Feistel cipher', 'Processes the whole block each round', 'Uses a 56-bit key', 'Has 16 rounds'], 1, 'SPN design.', 'medium'],
    ['AES decryption uses:', ['The same steps as encryption', 'Inverse transformations', 'Only AddRoundKey', 'DES'], 1, 'InvSubBytes, InvShiftRows, InvMixColumns.', 'medium'],
    ['Which AES transformation does NOT change byte values?', ['SubBytes', 'ShiftRows', 'MixColumns', 'AddRoundKey'], 1, 'It only moves them.', 'medium'],
    ['The NIST criteria for choosing AES were:', ['Security, cost, algorithm and implementation characteristics', 'Only speed', 'Key length only', 'Compatibility with DES'], 0, 'Three groups.', 'hard'],
    ['AES-256 key expansion produces:', ['44 words', '52 words', '60 words', '64 words'], 2, '15 round keys.', 'medium'],
    ['Before round 1, AES applies:', ['MixColumns', 'AddRoundKey', 'ShiftRows', 'Nothing'], 1, 'Initial key whitening.', 'easy'],
    ['In AES key expansion, w[5] = ', ['w[4] ⊕ w[0]', 'w[1] ⊕ w[4]', 'SubWord(w[4])', 'w[0] ⊕ Rcon'], 1, 'w[i] = w[i−4] ⊕ w[i−1] → w[1] ⊕ w[4].', 'hard'],
    ['AES block size compared with DES is:', ['Same', 'Double (128 vs 64)', 'Half', 'Variable'], 1, 'Larger block, safer against birthday problems.', 'easy'],
    ['The inverse MixColumns matrix uses:', ['01 02 03 01', '0E 0B 0D 09', '1B 36 6C D8', '63 7C 77 7B'], 1, 'Standard inverse.', 'hard'],
  ]
);
