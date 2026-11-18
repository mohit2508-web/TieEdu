// Module 9 — SHA-512 (+ SHA-1, MD5) (Term 2, slides 52–59). Padding numbers verified by script.
import { cnsModule } from './helpers';
import { table } from '../nineBlocks';

export const module9 = cnsModule(
  9,
  'SHA-512 and Other Hash Algorithms',
  'The SHA family table, SHA-512 padding and length, the eight initial buffers, the 80-word message schedule, the round function with Ch, Maj and Σ, and SHA-1 / MD5 for comparison.',
  [
    {
      id: 'cns-m9-1',
      title: 'SHA Family and SHA-512 Overview (Padding, Length, Buffers)',
      summary: 'SHA versions at a glance, then SHA-512 steps 1–3 and 5: pad to 896 mod 1024, append a 128-bit length, initialise eight 64-bit registers, chain the blocks.',
      minutes: 35,
      brief: [
        'SHA-512: message < 2¹²⁸ bits, block 1024 bits, word 64 bits, 80 rounds, digest 512 bits',
        'Step 1: pad with 1 then 0s so that length ≡ 896 (mod 1024) — always at least 1 padding bit',
        'Step 2: append 128-bit length → total is a multiple of 1024',
        'Step 3: 8 registers a–h initialised; Step 4: process each block (80 rounds); Step 5: output H_N',
      ],
      diagram: {
        title: 'SHA-512 overall processing (Merkle–Damgård)',
        mermaid: `flowchart LR
  M["Message + padding + 128-bit length<br/>N × 1024 bits"] --> B1["M1"]
  M --> B2["M2"]
  M --> BN["MN"]
  IV["IV = H0 (512 bits)"] --> F1["F (80 rounds)"]
  B1 --> F1 --> A1(("+")) --> H1["H1"]
  IV --> A1
  H1 --> F2["F"]
  B2 --> F2 --> A2(("+")) --> H2["H2"]
  H1 --> A2
  H2 -.-> FN["F"]
  BN --> FN --> AN(("+")) --> HN["HN = 512-bit digest"]`,
        hook: '"Pad to 896, add 128, chain with F, add mod 2⁶⁴." 896 + 128 = 1024 — that is why the padding target is 896.',
      },
      points: `### The SHA family (slide 52)
| | SHA-1 | SHA-224 | SHA-256 | SHA-384 | SHA-512 |
|---|---|---|---|---|---|
| Digest | 160 | 224 | 256 | 384 | 512 |
| Message size | < 2⁶⁴ | < 2⁶⁴ | < 2⁶⁴ | < 2¹²⁸ | < 2¹²⁸ |
| Block | 512 | 512 | 512 | 1024 | 1024 |
| Word | 32 | 32 | 32 | 64 | 64 |
| Steps | 80 | 64 | 64 | 80 | 80 |

### SHA-512 logic (slides 53–56)
1. **Append padding bits**: a single 1 followed by 0s so the length is **896 mod 1024**. Padding is **1 to 1024 bits** (always added).
2. **Append length**: the original length L as a **128-bit** unsigned integer (L mod 2¹²⁸).
3. **Initialise the hash buffer**: eight 64-bit registers a–h (512 bits), big-endian. Values = first 64 bits of the fractional parts of the **square roots of the first 8 primes**:
   a = 6A09E667F3BCC908, b = BB67AE8584CAA73B, c = 3C6EF372FE94F82B, d = A54FF53A5F1D36F1,
   e = 510E527FADE682D1, f = 9B05688C2B3E6C1F, g = 1F83D9ABFB41BD6B, h = 5BE0CD19137E2179.
4. **Process each 1024-bit block** in 80 rounds (next lessons).
5. **Output**: H₀ = IV, Hᵢ = SUM₆₄(Hᵢ₋₁, abcdefghᵢ), **MD = H_N** (512 bits).`,
      extras: [
        table('Padding practice (computed)', ['Message length L', 'Padding bits', 'Total with length', 'Blocks'], [
          ['24', '872', '1024', '1'],
          ['896', '1024', '2048', '2'],
          ['1000', '920', '2048', '2'],
          ['1500', '420', '2048', '2'],
          ['1919', '1', '2048', '2'],
        ]),
      ],
      worked: {
        title: 'Padding for a 1500-bit message',
        problem: 'How many padding bits and how many 1024-bit blocks?',
        steps: [
          { title: 'Target', desc: 'L + p ≡ 896 (mod 1024)' },
          { title: 'Compute', desc: '1500 mod 1024 = 476 → p = 896 − 476 = 420 (one 1-bit and 419 zeros)' },
          { title: 'Add length', desc: '1500 + 420 + 128 = 2048 bits' },
          { title: 'Blocks', desc: '2048 / 1024 = 2' },
        ],
        solution: '420 padding bits, 2 blocks. If L mod 1024 = 896 already (e.g. L = 896), a full 1024 bits of padding are added.',
      },
      pyq: [
        { topic: 'SHA-512 / SHA-1', asked: [
          ['2024', 'Explain hash functions. Discuss SHA-512 with all required steps, round function and block diagram.'],
          ['2022', 'Explain the SHA-512 algorithm in detail.'],
          ['2024', 'Explain the processes involved in the SHA algorithm for maintaining integrity.'],
          ['2021', 'Write the steps involved in the generation of a message digest.'],
        ] },
      ],
      exam: {
        two: ['Why does SHA-512 pad the message to 896 mod 1024?', 'So that after appending the 128-bit length field the total is an exact multiple of 1024 bits (896 + 128 = 1024), the block size.'],
        five: [
          'Explain the steps of SHA-512.',
          '• Step 1 padding to 896 mod 1024\n• Step 2 128-bit length\n• Step 3 eight 64-bit buffers (a = 6A09E667F3BCC908 …)\n• Step 4 80 rounds per block\n• Step 5 output H_N, addition mod 2⁶⁴',
        ],
        ten: [
          'Explain SHA-512 with block diagrams.',
          '1. SHA family table\n2. Overall diagram (blocks, F, +, H chain)\n3. Steps 1–3 and 5 with numbers\n4. Single-block processing (80 rounds, Wₜ, Kₜ)\n5. Round function (next lesson)\n6. Security: 256-bit collision resistance\n\nExaminer gives marks for: both diagrams, padding/length rule, buffer initialisation, the round function.',
        ],
      },
      traps: [
        { mistake: 'Padding to 448 mod 512 for SHA-512', fix: '448/512 is SHA-1/SHA-256. SHA-512 uses 896/1024 with a 128-bit length.' },
        { mistake: 'Adding no padding when the length already fits', fix: 'Padding is always added (1 to 1024 bits).' },
        { mistake: 'Writing digest 512 = block 512', fix: 'Block 1024, buffer/digest 512.' },
      ],
      card: [
        'SHA-512: block 1024, word 64, 80 rounds, digest 512, message < 2¹²⁸',
        'Pad 1 then 0s to 896 mod 1024 (1–1024 bits); + 128-bit length',
        'Buffers a–h: sqrt of first 8 primes; a = 6A09E667F3BCC908',
        'Hᵢ = Hᵢ₋₁ + F(…) word-wise mod 2⁶⁴; MD = H_N',
        'L = 1500 → 420 pad bits, 2 blocks',
      ],
      quiz: [
        ['SHA-512 block size is:', ['512 bits', '1024 bits', '256 bits', '64 bits'], 1, 'Digest is 512, block 1024.'],
        ['SHA-512 pads the message to a length congruent to:', ['448 mod 512', '896 mod 1024', '960 mod 1024', '0 mod 1024'], 1, 'Then +128.'],
        ['The length field in SHA-512 is:', ['64 bits', '128 bits', '32 bits', '512 bits'], 1, 'Slide 54.'],
        ['How many rounds does SHA-512 use per block?', ['64', '80', '16', '10'], 1, 'Same as SHA-1.'],
        ['SHA-512 initial buffer values come from:', ['Cube roots of 80 primes', 'Square roots of the first 8 primes', 'Random numbers', 'The key'], 1, 'Kₜ uses cube roots.'],
      ],
    },
    {
      id: 'cns-m9-2',
      title: 'SHA-512 Message Schedule (W₀ … W₇₉) and Constants Kₜ',
      summary: 'How one 1024-bit block becomes eighty 64-bit words using σ₀ and σ₁, and where the 80 round constants come from.',
      minutes: 30,
      brief: [
        'W₀ … W₁₅ = the sixteen 64-bit words of the block',
        'For t = 16 … 79: Wₜ = σ₁(Wₜ₋₂) + Wₜ₋₇ + σ₀(Wₜ₋₁₅) + Wₜ₋₁₆ (mod 2⁶⁴)',
        'σ₀(x) = ROTR¹ ⊕ ROTR⁸ ⊕ SHR⁷ ; σ₁(x) = ROTR¹⁹ ⊕ ROTR⁶¹ ⊕ SHR⁶',
        'Kₜ = first 64 bits of the fractional parts of the cube roots of the first 80 primes',
      ],
      diagram: {
        title: 'Message schedule',
        mermaid: `flowchart LR
  M["Block Mᵢ (1024 bits)"] --> W["W0 … W15<br/>(16 × 64 bits)"]
  W --> F["For t = 16 … 79"]
  F --> S1["σ1(W(t−2))"]
  F --> W7["W(t−7)"]
  F --> S0["σ0(W(t−15))"]
  F --> W16["W(t−16)"]
  S1 --> A(("+ mod 2⁶⁴"))
  W7 --> A
  S0 --> A
  W16 --> A
  A --> WT["W(t)"]`,
        hook: 'Remember the four offsets "2, 7, 15, 16": σ₁ on t−2, plain t−7, σ₀ on t−15, plain t−16.',
      },
      points: `### Building the 80 words
1. Split the 1024-bit block into **16 words W₀ … W₁₅** (64 bits each).
2. For t = 16 … 79: **Wₜ = σ₁(Wₜ₋₂) + Wₜ₋₇ + σ₀(Wₜ₋₁₅) + Wₜ₋₁₆**, additions mod 2⁶⁴.
3. Example (PYQ "show W₁₆ … W₁₉"):
   - W₁₆ = σ₁(W₁₄) + W₉ + σ₀(W₁) + W₀
   - W₁₇ = σ₁(W₁₅) + W₁₀ + σ₀(W₂) + W₁
   - W₁₈ = σ₁(W₁₆) + W₁₁ + σ₀(W₃) + W₂
   - W₁₉ = σ₁(W₁₇) + W₁₂ + σ₀(W₄) + W₃

### Functions
- **ROTRⁿ(x)**: circular **right** rotation of the 64-bit x by n bits.
- **SHRⁿ(x)**: **right shift** of x by n bits, zeros filled on the **left**. (The slide wrongly says "left shift … padding on the right".)
- σ₀(x) = ROTR¹(x) ⊕ ROTR⁸(x) ⊕ SHR⁷(x)
- σ₁(x) = ROTR¹⁹(x) ⊕ ROTR⁶¹(x) ⊕ SHR⁶(x)

### Round constants Kₜ (slide 58)
- 80 constants, 64 bits each; K₀ = 428A2F98D728AE22.
- They are "nothing-up-my-sleeve" numbers: fractional parts of the **cube roots of the first 80 primes**, so no hidden weakness can be planted.`,
      pyq: [
        { topic: 'SHA-512 / SHA-1', asked: [
          ['2024', 'Illustrate deriving eighty 64-bit words from 1024 bits for a single block and discuss the single round function in SHA-512. Show the values of W16, W17, W18 and W19.'],
        ] },
      ],
      exam: {
        two: ['How are the constants Kₜ of SHA-512 obtained?', 'Kₜ (t = 0 … 79) are the first 64 bits of the fractional parts of the cube roots of the first 80 prime numbers; K₀ = 428A2F98D728AE22.'],
        five: [
          'Explain how SHA-512 derives 80 words from a 1024-bit block; give W16–W19.',
          '• W0–W15 directly from the block\n• Formula with σ₀, σ₁\n• Definitions of ROTR and SHR\n• W16 … W19 written out\n• Diagram',
        ],
        ten: [
          'Explain the processing of a single 1024-bit block in SHA-512.',
          '1. Diagram: message schedule → 80 rounds → word-wise addition with Hᵢ₋₁\n2. Message schedule formula and W16–W19\n3. Kₜ constants\n4. Round function (Ch, Maj, Σ₀, Σ₁, T1, T2)\n5. Final addition mod 2⁶⁴\n\nExaminer gives marks for: the schedule formula, σ definitions, round equations, the diagram.',
        ],
      },
      traps: [
        { mistake: 'Copying the slide’s "SHR = left shift"', fix: 'SHR is a right shift with zeros entering on the left.' },
        { mistake: 'Using XOR for "+" in the schedule', fix: '"+" is addition mod 2⁶⁴; ⊕ only appears inside σ.' },
        { mistake: 'Confusing σ (schedule) with Σ (round function)', fix: 'Small σ₀/σ₁ build Wₜ; capital Σ₀/Σ₁ act on a and e in each round.' },
      ],
      card: [
        'W0–W15 from block; Wₜ = σ1(Wₜ₋₂) + Wₜ₋₇ + σ0(Wₜ₋₁₅) + Wₜ₋₁₆',
        'σ0 = ROTR1 ⊕ ROTR8 ⊕ SHR7 · σ1 = ROTR19 ⊕ ROTR61 ⊕ SHR6',
        'SHR = right shift (slide error says left)',
        'Kₜ = cube roots of first 80 primes; K0 = 428A2F98D728AE22',
      ],
      quiz: [
        ['W₁₆ = σ₁(W₁₄) + W₉ + σ₀(W₁) + …', ['W₀', 'W₂', 'W₁₅', 'W₇'], 0, 'Offset 16.'],
        ['σ₀(x) in SHA-512 uses:', ['ROTR1, ROTR8, SHR7', 'ROTR19, ROTR61, SHR6', 'ROTR28, 34, 39', 'ROTR14, 18, 41'], 0, 'Schedule function.'],
        ['SHRⁿ(x) is:', ['Left shift', 'Right shift with zeros on the left', 'Rotation', 'XOR'], 1, 'Slide wording is wrong.'],
        ['How many 64-bit words are generated per block?', ['16', '64', '80', '1024'], 2, 'W0 … W79.'],
        ['Kₜ constants come from:', ['Square roots of first 8 primes', 'Cube roots of first 80 primes', 'Random', 'The key'], 1, 'Slide 58.'],
      ],
    },
    {
      id: 'cns-m9-3',
      title: 'SHA-512 Round Function, and SHA-1 / MD5',
      summary: 'One round: T1 and T2 from Ch, Maj, Σ₀, Σ₁, Wₜ and Kₜ, then the register shift — plus how SHA-1 and MD5 compare and why they are retired.',
      minutes: 35,
      brief: [
        'T1 = h + Ch(e,f,g) + Σ₁(e) + Wₜ + Kₜ ; T2 = Σ₀(a) + Maj(a,b,c)',
        'New registers: h=g, g=f, f=e, e=d+T1, d=c, c=b, b=a, a=T1+T2',
        'Ch(e,f,g) = (e∧f) ⊕ (¬e∧g) ; Maj(a,b,c) = (a∧b) ⊕ (a∧c) ⊕ (b∧c)',
        'SHA-1: 160-bit, 80 steps, collision found 2017; MD5: 128-bit, 64 steps, broken',
      ],
      diagram: {
        title: 'SHA-512 round t',
        mermaid: `flowchart TB
  E["e, f, g"] --> CH["Ch(e,f,g)"]
  E2["e"] --> SG1["Σ1(e)"]
  H["h"] --> T1(("T1 = h + Ch + Σ1 + Wt + Kt"))
  CH --> T1
  SG1 --> T1
  W["Wt"] --> T1
  K["Kt"] --> T1
  A["a, b, c"] --> MJ["Maj(a,b,c)"]
  A2["a"] --> SG0["Σ0(a)"]
  MJ --> T2(("T2 = Σ0 + Maj"))
  SG0 --> T2
  T1 --> NA["new a = T1 + T2"]
  T2 --> NA
  T1 --> NE["new e = d + T1"]`,
        hook: '"Ch chooses, Maj votes." Only a and e get new values; the other six just slide down one place (a→b→c→d, e→f→g→h).',
      },
      points: `### One round (slide 59)
1. **T1 = h + Ch(e, f, g) + Σ₁(e) + Wₜ + Kₜ**
2. **T2 = Σ₀(a) + Maj(a, b, c)**
3. h = g, g = f, f = e, **e = d + T1**, d = c, c = b, b = a, **a = T1 + T2** (all mod 2⁶⁴).

### Functions
- **Ch(e, f, g) = (e AND f) ⊕ (NOT e AND g)** — "if e then f else g".
- **Maj(a, b, c) = (a AND b) ⊕ (a AND c) ⊕ (b AND c)** — majority bit.
- **Σ₀(a) = ROTR²⁸ ⊕ ROTR³⁴ ⊕ ROTR³⁹**
- **Σ₁(e) = ROTR¹⁴ ⊕ ROTR¹⁸ ⊕ ROTR⁴¹**
- After round 79, add the 8 words to Hᵢ₋₁ mod 2⁶⁴. (The slide says Wₜ is from "the current 512-bit block" — it is the 1024-bit block.)

### SHA-1 and MD5 (asked as comparisons)
| | MD5 | SHA-1 | SHA-512 |
|---|---|---|---|
| Digest | 128 | 160 | 512 |
| Block | 512 | 512 | 1024 |
| Steps | 64 (4 rounds × 16) | 80 (4 × 20) | 80 |
| Registers | 4 × 32 | 5 × 32 | 8 × 64 |
| Collision security | broken (2004) | broken (2017, SHAttered) | 2²⁵⁶ |

- SHA-1 functions per 20 steps: Ch, Parity, Maj, Parity; uses ROTL⁵ and ROTL³⁰.
- Whirlpool (asked once): 512-bit hash built on an AES-like block cipher (Miyaguchi–Preneel).`,
      pyq: [
        { topic: 'SHA-512 / SHA-1', asked: [
          ['2025', 'Illustrate SHA-1: how a 512-bit block becomes a 160-bit digest — padding, block processing, output.'],
          ['2022', 'Illustrate the working of SHA-1 with a diagram.'],
          ['2021', 'What is SHA-1? What arithmetic and logical functions are used in SHA?'],
          ['2026', 'Explain SHA-1 and discuss its security limitations.'],
        ] },
        { topic: 'MD5 / Whirlpool', asked: [
          ['2025', 'Differentiate between MD5 and SHA-1.'],
          ['2022', 'Explain the MD-5 algorithm in detail.'],
          ['2020', 'Explain the steps of message digest generation in Whirlpool with a block diagram.'],
        ] },
      ],
      exam: {
        two: ['Define the Ch and Maj functions of SHA-512.', 'Ch(e,f,g) = (e∧f) ⊕ (¬e∧g): each bit of e chooses between f and g. Maj(a,b,c) = (a∧b) ⊕ (a∧c) ⊕ (b∧c): each output bit is the majority of the three input bits.'],
        five: [
          'Compare MD5, SHA-1 and SHA-512.',
          '• Table: digest, block, steps, registers, security\n• Both MD5 and SHA-1 have practical collisions\n• Use SHA-256/512',
        ],
        ten: [
          'Explain the SHA-512 round function with a diagram.',
          '1. Round diagram (a–h, Ch, Maj, Σ₀, Σ₁, Wₜ, Kₜ)\n2. T1 and T2 equations\n3. Register update rule\n4. Definitions of Ch, Maj, Σ₀, Σ₁ with rotation amounts\n5. Final addition and output\n\nExaminer gives marks for: diagram, T1/T2, register shifts, function definitions.',
        ],
      },
      traps: [
        { mistake: 'Updating every register with new values', fix: 'Only a (T1 + T2) and e (d + T1) are new; the rest shift.' },
        { mistake: 'Mixing Σ and σ rotation amounts', fix: 'Σ₀: 28/34/39, Σ₁: 14/18/41; σ₀: 1/8/SHR7, σ₁: 19/61/SHR6.' },
        { mistake: 'Calling SHA-1 secure', fix: 'A real collision was published in 2017; it is deprecated.' },
      ],
      card: [
        'T1 = h + Ch(e,f,g) + Σ1(e) + Wt + Kt; T2 = Σ0(a) + Maj(a,b,c)',
        'a = T1+T2, e = d+T1, others shift down',
        'Ch = (e∧f)⊕(¬e∧g); Maj = (a∧b)⊕(a∧c)⊕(b∧c)',
        'Σ0: 28,34,39 · Σ1: 14,18,41',
        'MD5 128/64 steps · SHA-1 160/80 · both broken',
      ],
      quiz: [
        ['In SHA-512, new e equals:', ['T1 + T2', 'd + T1', 'c', 'h'], 1, 'Register update.'],
        ['Maj(a, b, c) outputs:', ['The majority bit', 'a if b else c', 'a ⊕ b ⊕ c', 'NOT a'], 0, 'Majority.'],
        ['Σ₁(e) uses rotations:', ['28, 34, 39', '14, 18, 41', '1, 8, 7', '19, 61, 6'], 1, 'Round function.'],
        ['SHA-1 produces a digest of:', ['128 bits', '160 bits', '256 bits', '512 bits'], 1, 'Five 32-bit words.'],
        ['MD5 digest size is:', ['128 bits', '160 bits', '64 bits', '256 bits'], 0, 'Four 32-bit words.'],
      ],
    },
  ],
  [
    ['SHA-256 block size is:', ['512 bits', '1024 bits', '256 bits', '128 bits'], 0, 'SHA-384/512 use 1024.', 'easy'],
    ['SHA-384 and SHA-512 word size:', ['32 bits', '64 bits', '16 bits', '128 bits'], 1, 'Slide 52.', 'easy'],
    ['A 1500-bit message in SHA-512 gets how many padding bits?', ['420', '476', '548', '128'], 0, '896 − 476.', 'hard'],
    ['If L ≡ 896 (mod 1024) already, SHA-512 adds:', ['0 padding bits', '1024 padding bits', '128 bits', '896 bits'], 1, 'Padding is always added.', 'hard'],
    ['SHA-512 addition is performed modulo:', ['2³²', '2⁶⁴', '2⁵¹²', '10'], 1, 'Word-wise.', 'easy'],
    ['Register "a" initial value is:', ['6A09E667F3BCC908', '428A2F98D728AE22', '0123456789ABCDEF', '5BE0CD19137E2179'], 0, 'Square root of 2.', 'medium'],
    ['K₀ in SHA-512 is:', ['6A09E667F3BCC908', '428A2F98D728AE22', '0', 'FFFFFFFF'], 1, 'Cube root of 2.', 'medium'],
    ['W₁₉ = σ₁(W₁₇) + W₁₂ + σ₀(W₄) + …', ['W₃', 'W₄', 'W₂', 'W₁'], 0, 't−16.', 'hard'],
    ['σ₁ in the message schedule includes:', ['SHR⁶', 'SHR⁷', 'ROTR²⁸', 'ROTR¹⁴'], 0, 'ROTR19 ⊕ ROTR61 ⊕ SHR6.', 'hard'],
    ['Ch(e, f, g) =', ['(e∧f) ⊕ (¬e∧g)', '(e∧f) ⊕ (e∧g) ⊕ (f∧g)', 'e ⊕ f ⊕ g', '¬e'], 0, 'Choose.', 'medium'],
    ['T2 in SHA-512 is:', ['Σ₀(a) + Maj(a,b,c)', 'h + Ch + Σ₁ + W + K', 'd + T1', 'a + e'], 0, 'Round function.', 'medium'],
    ['The SHA-512 digest is taken from:', ['H₀', 'H_N after the last block', 'W₇₉', 'K₇₉'], 1, 'MD = H_N.', 'easy'],
    ['Which hash had a practical collision published in 2017?', ['SHA-512', 'SHA-1', 'SHA-256', 'SHA-3'], 1, 'SHAttered.', 'medium'],
    ['MD5 processes blocks of:', ['512 bits', '1024 bits', '128 bits', '160 bits'], 0, 'Like SHA-1.', 'medium'],
    ['The slide statement "SHR = left shift" is:', ['Correct', 'Wrong — SHR is a right shift', 'Only for SHA-1', 'Only for MD5'], 1, 'Trap.', 'medium'],
    ['How many registers does SHA-512 use?', ['4', '5', '8', '16'], 2, 'a–h.', 'easy'],
    ['Only two registers receive new computed values each round:', ['a and e', 'b and f', 'c and g', 'd and h'], 0, 'Others shift.', 'medium'],
    ['SHA-512 maximum message length:', ['< 2⁶⁴ bits', '< 2¹²⁸ bits', '< 2⁵¹² bits', 'Unlimited'], 1, '128-bit length field.', 'easy'],
  ]
);
