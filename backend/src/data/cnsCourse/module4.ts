// Module 4 — Block Ciphers & DES (Term 1)
// S-box lookups were computed from the real S1 table by script.
import { cnsModule } from './helpers';
import { table } from '../nineBlocks';

export const module4 = cnsModule(
  4,
  'Block Ciphers & DES',
  'Block vs stream ciphers, the Feistel structure, confusion and diffusion, the complete DES (structure, round function, S-boxes, key schedule), why decryption reverses encryption, weak keys, Double DES and Triple DES.',
  [
    {
      id: 'cns-m4-1',
      title: 'Block vs Stream Ciphers and the Feistel Structure',
      summary: 'How a block cipher differs from a stream cipher, Shannon’s confusion and diffusion, and the Feistel round that DES is built on.',
      minutes: 30,
      brief: [
        'Stream cipher: one bit/byte at a time, XOR with a key stream (RC4). Block cipher: fixed-size blocks (DES 64-bit, AES 128-bit)',
        'Confusion hides the key–ciphertext relation (substitution); diffusion spreads each plaintext bit over many ciphertext bits (permutation)',
        'Feistel round: Lᵢ = Rᵢ₋₁, Rᵢ = Lᵢ₋₁ ⊕ F(Rᵢ₋₁, Kᵢ)',
        'Feistel decryption = same structure with subkeys in reverse order — F need not be invertible',
      ],
      diagram: {
        title: 'One Feistel round',
        mermaid: `flowchart TB
  IN["Input block = L(i−1) ‖ R(i−1)"] --> L["L(i−1)"]
  IN --> R["R(i−1)"]
  R --> F["F( R(i−1), K(i) )"]
  K["Round key K(i)"] --> F
  F --> X(("⊕"))
  L --> X
  R --> NL["New left L(i) = R(i−1)"]
  X --> NR["New right R(i) = L(i−1) ⊕ F"]`,
        hook: '"Right goes left unchanged; left gets XORed with F of right." Then the halves swap. Decryption runs the same picture with keys K16 … K1.',
      },
      points: `### Stream vs block
1. **Stream**: encrypts bit/byte by bit: Cᵢ = Pᵢ ⊕ kᵢ (RC4, OTP). Fast, no padding, small error spread.
2. **Block**: encrypts n-bit blocks as a unit (DES 64, AES 128). Needs padding and a **mode of operation** (Module 6).

### Shannon: confusion and diffusion
1. **Confusion** — make the relation between **key and ciphertext** as complex as possible → **substitution (S-boxes)**.
2. **Diffusion** — spread each **plaintext bit** over many ciphertext bits → **permutation / mixing**.
3. **Product cipher** — alternate substitution and permutation for many rounds (S-P network).
4. **Avalanche effect** — changing one input bit (or key bit) changes about **half** the output bits.

### Feistel structure
1. Split the block into halves L₀, R₀.
2. Each round: **Lᵢ = Rᵢ₋₁**, **Rᵢ = Lᵢ₋₁ ⊕ F(Rᵢ₋₁, Kᵢ)**.
3. After the last round the halves are swapped.
4. **Decryption = same algorithm, subkeys reversed.** F can be any function — it never has to be inverted.

### Feistel design parameters (5-mark list)
Block size · key size · number of rounds · subkey generation algorithm · round function F · fast software encryption/decryption · ease of analysis.

### Is AES a Feistel cipher? (PYQ)
**No.** AES is a substitution–permutation network: every round transforms the **whole** block, and decryption needs inverse operations.`,
      extras: [
        table('Block vs stream cipher', ['Point', 'Block cipher', 'Stream cipher'], [
          ['Unit', 'Fixed block (64/128 bits)', 'Bit or byte'],
          ['Example', 'DES, AES, 3DES', 'RC4, OTP, A5/1'],
          ['Speed / hardware', 'Slower, more complex', 'Faster, simpler'],
          ['Padding', 'Needed', 'Not needed'],
          ['Error propagation', 'Whole block (depends on mode)', 'Only that bit'],
          ['Key reuse risk', 'Lower (with IV/mode)', 'Never reuse key stream'],
        ]),
      ],
      pyq: [
        { topic: 'Feistel / block design / confusion-diffusion', asked: [
          ['2020', 'Draw and discuss the structure of a single Feistel round. Does AES follow the Feistel structure?'],
          ['2026', 'Explain the Feistel structure in modern block ciphers.'],
          ['2026', 'Discuss Shannon’s concepts of confusion and diffusion with examples from DES.'],
          ['2023', 'Define avalanche effect.'],
          ['2025', 'Interpret the block cipher design principles.'],
        ] },
        { topic: 'Block vs stream cipher', asked: [
          ['2021', 'Differentiate between a block cipher and a stream cipher.'],
          ['2023', 'Describe the differences between block and stream ciphers with examples.'],
        ] },
      ],
      exam: {
        two: ['Define confusion and diffusion.', 'Confusion makes the relationship between key and ciphertext complex (achieved by substitution/S-boxes). Diffusion spreads the influence of each plaintext bit over many ciphertext bits (achieved by permutation).'],
        five: [
          'Explain the Feistel cipher structure.',
          '• Diagram of one round with L, R, F, Kᵢ, ⊕\n• Equations Lᵢ = Rᵢ₋₁, Rᵢ = Lᵢ₋₁ ⊕ F(Rᵢ₋₁, Kᵢ)\n• Final swap\n• Decryption with reversed keys — F need not be invertible\n• Design parameters list',
        ],
        ten: [
          'Explain the Feistel structure and prove that its decryption reverses encryption.',
          '1. Full Feistel diagram (2 rounds drawn)\n2. Round equations\n3. Proof: in decryption round 1, LD₁ = RD₀ = LE₁₆ = RE₁₅ and RD₁ = LD₀ ⊕ F(RD₀, K₁₆) = RE₁₆ ⊕ F(RE₁₅, K₁₆) = LE₁₅ — so each decryption round undoes one encryption round\n4. Design parameters and their trade-offs\n5. DES as the example; AES is not Feistel\n\nExaminer gives marks for: diagram, equations, the proof step, design parameters.',
        ],
      },
      traps: [
        { mistake: 'Saying the Feistel F function must be invertible', fix: 'It never runs backwards; XOR undoes it. Only the order of subkeys changes.' },
        { mistake: 'Calling AES a Feistel cipher', fix: 'AES is an S-P network operating on the full 128-bit state.' },
        { mistake: 'Mixing up confusion and diffusion', fix: 'Confusion ↔ key (substitution). Diffusion ↔ plaintext statistics (permutation).' },
      ],
      card: [
        'Stream = bit/byte XOR keystream; block = 64/128-bit blocks + mode',
        'Confusion = substitution (key ↔ C); diffusion = permutation (P spread)',
        'Feistel: Lᵢ = Rᵢ₋₁, Rᵢ = Lᵢ₋₁ ⊕ F(Rᵢ₋₁, Kᵢ); decrypt = keys reversed',
        'Avalanche: 1 bit in → ~half bits out change; AES is not Feistel',
      ],
      quiz: [
        ['In a Feistel round, the new left half Lᵢ equals:', ['Lᵢ₋₁ ⊕ F', 'Rᵢ₋₁', 'F(Lᵢ₋₁)', 'Kᵢ'], 1, 'The old right half moves to the left.'],
        ['Feistel decryption uses:', ['The inverse of F', 'The same algorithm with subkeys in reverse order', 'A different structure', 'Only the last subkey'], 1, 'XOR cancels F.'],
        ['Confusion is mainly achieved by:', ['Permutation', 'Substitution (S-boxes)', 'Padding', 'Compression'], 1, 'Substitution hides the key relation.'],
        ['Which is a stream cipher?', ['DES', 'AES', 'RC4', '3DES'], 2, 'RC4 produces a key stream.'],
        ['Does AES use the Feistel structure?', ['Yes, 16 rounds', 'No, it is a substitution–permutation network', 'Only for 256-bit keys', 'Only in decryption'], 1, 'Whole state per round.'],
      ],
    },
    {
      id: 'cns-m4-2',
      title: 'DES: Overall Structure and the Round Function',
      summary: '64-bit block, 56-bit key, 16 Feistel rounds — IP, expansion, key XOR, eight S-boxes, P-box, final permutation — with bit counts on every arrow.',
      minutes: 40,
      brief: [
        'DES: 64-bit block, 64-bit key of which 56 bits are used, 16 rounds, 48-bit round keys',
        'Structure: IP → 16 Feistel rounds → 32-bit swap → IP⁻¹ (final permutation)',
        'Round function F: expand 32 → 48, XOR 48-bit key, 8 S-boxes 6 → 4 (48 → 32), permutation P',
        'S-boxes are the only non-linear part — the heart of DES security',
      ],
      diagram: {
        title: 'DES round function F (bits on every arrow)',
        mermaid: `flowchart TB
  R["R(i−1): 32 bits"] --> E["Expansion permutation E<br/>32 → 48 bits"]
  E --> X(("⊕"))
  K["Round key K(i): 48 bits"] --> X
  X --> S["8 S-boxes S1 … S8<br/>each 6 bits → 4 bits<br/>48 → 32 bits"]
  S --> P["Permutation P<br/>32 → 32 bits"]
  P --> OUT["F output: 32 bits<br/>XOR with L(i−1)"]`,
        hook: '"E-X-S-P": Expand, XOR, S-box, Permute — 32 → 48 → 48 → 32 → 32. The whole cipher is "IP, 16 rounds, swap, IP⁻¹".',
      },
      points: `### DES at a glance (2-mark facts)
- Block **64 bits** · key **64 bits, 56 effective** (8 parity bits) · **16 rounds** · subkeys **48 bits** · Feistel.

### Overall structure
1. **Initial permutation (IP)** on the 64-bit plaintext.
2. Split into **L₀, R₀** (32 bits each).
3. **16 Feistel rounds** with subkeys K₁ … K₁₆.
4. **32-bit swap** of the halves (R₁₆ ‖ L₁₆).
5. **Final permutation IP⁻¹** → 64-bit ciphertext. IP and IP⁻¹ add no security; they are inverses.

### Round function F(R, K)
1. **Expansion E**: 32 → 48 bits (8 groups of 4 become 6 by copying the neighbouring bits). *Why?* So the 32-bit half can be XORed with a 48-bit key, and one input bit affects two S-boxes → faster avalanche.
2. **XOR** with the 48-bit round key.
3. **S-boxes**: 8 boxes, each **6 bits in → 4 bits out**. Outer bits (1 and 6) choose the **row** (0–3); middle 4 bits choose the **column** (0–15).
4. **Permutation P** on the 32 bits spreads each S-box output over 4 different S-boxes next round (diffusion).

### Why S-boxes matter (PYQ: "most security-critical component")
- The only **non-linear** step — without them DES would be a linear system solvable by algebra.
- Designed to resist **differential cryptanalysis**: no output bit is a linear function of the inputs, changing one input bit changes at least two output bits.`,
      extras: [
        table('S-box lookup (S1) — how to read a 6-bit input', ['6-bit input', 'Row = bits 1 & 6', 'Column = bits 2–5', 'S1 output'], [
          ['011011', '01 = 1', '1101 = 13', '5 = 0101'],
          ['101010', '10 = 2', '0101 = 5', '6 = 0110'],
          ['000000', '00 = 0', '0000 = 0', '14 = 1110'],
          ['111111', '11 = 3', '1111 = 15', '13 = 1101'],
        ]),
      ],
      worked: {
        title: 'Trace one 6-bit group through S1',
        problem: 'After the XOR with the round key, the first 6 bits are 011011. What does S1 output?',
        steps: [
          { title: 'Row', desc: 'First and last bits: 0 … 1 → 01 = row 1' },
          { title: 'Column', desc: 'Middle four bits: 1101 = column 13' },
          { title: 'Look up', desc: 'S1, row 1: 0 15 7 4 14 2 13 1 10 6 12 11 9 5 3 8 → column 13 = 5' },
          { title: 'Output', desc: '5 = 0101 (4 bits)' },
        ],
        solution: 'S1(011011) = 0101. All eight S-boxes together turn 48 bits into 32 bits.',
      },
      pyq: [
        { topic: 'DES: structure, round, S-box', asked: [
          ['2025', 'Explain the working of the DES algorithm, including its key structure and encryption process.'],
          ['2024', 'Discuss the working of DES in detail with suitable diagram.'],
          ['2021', 'Draw the functionality diagram of one DES round with the number of bits in each flow of data.'],
          ['2022', 'What is the most security-critical component of the DES round function? Describe it.'],
          ['2024', 'Why does the DES function need an expansion permutation?'],
          ['2020', 'A standard DES implementation accepts ___ bits of plaintext, ___ bits of key, and has ___ rounds.'],
        ] },
      ],
      exam: {
        two: ['Why does DES need the expansion permutation?', 'The 32-bit right half must be XORed with a 48-bit round key, so E expands 32 → 48 bits. Because bits are duplicated, one input bit feeds two S-boxes, which speeds up the avalanche effect.'],
        five: [
          'Explain the DES round function with a diagram.',
          '• Diagram E → ⊕ K → S1…S8 → P with bit counts\n• Expansion 32→48 and why\n• S-box rule (row = outer bits, column = middle bits) + one lookup\n• Permutation P for diffusion\n• Output XOR with Lᵢ₋₁',
        ],
        ten: [
          'Explain DES encryption with a neat diagram.',
          '1. Parameters: 64/56/16/48\n2. Overall diagram: IP → 16 rounds → swap → IP⁻¹, key schedule on the side\n3. One round (Feistel) with equations\n4. Round function E-X-S-P with bit counts and an S-box example\n5. Key schedule summary (PC-1, shifts, PC-2 — next lesson)\n6. Decryption = same with K₁₆ … K₁\n\nExaminer gives marks for: both diagrams with bit sizes, round equations, S-box explanation, decryption note.',
        ],
      },
      traps: [
        { mistake: 'Writing the DES key as 64 bits effective', fix: '64 bits are supplied, but 8 are parity → 56-bit effective key.' },
        { mistake: 'Taking the S-box row from the first two bits', fix: 'Row = first and LAST bit; column = the middle four.' },
        { mistake: 'Forgetting the 32-bit swap before IP⁻¹', fix: 'Write R₁₆ ‖ L₁₆ — it is what makes decryption use the same structure.' },
      ],
      card: [
        'DES: 64-bit block, 56-bit key, 16 rounds, 48-bit subkeys',
        'IP → 16 Feistel rounds → swap → IP⁻¹',
        'F = E (32→48) · ⊕K · 8 S-boxes (6→4) · P (32)',
        'S-box: row = bits 1&6, column = bits 2–5; S1(011011) = 0101',
        'S-boxes = only non-linear part; resist differential cryptanalysis',
      ],
      quiz: [
        ['DES effective key length is:', ['64 bits', '56 bits', '48 bits', '128 bits'], 1, '8 of the 64 bits are parity.'],
        ['Each DES S-box maps:', ['4 bits to 6', '6 bits to 4', '8 bits to 8', '32 bits to 48'], 1, '48 → 32 across eight boxes.'],
        ['The expansion permutation changes:', ['64 → 56', '32 → 48', '48 → 32', '56 → 48'], 1, 'Right half to subkey size.'],
        ['For S-box input 011011, the row is:', ['0', '1', '2', '3'], 1, 'Outer bits 0 and 1 → 01.'],
        ['How many rounds does DES have?', ['10', '12', '16', '32'], 2, '16 Feistel rounds.'],
      ],
    },
    {
      id: 'cns-m4-3',
      title: 'DES Key Schedule, Decryption, Weak Keys and Strength',
      summary: 'PC-1, circular shifts and PC-2; why DES decryption is the inverse of encryption; weak, semi-weak and possibly weak keys; the complementation property and attacks on DES.',
      minutes: 35,
      brief: [
        'Key schedule: PC-1 (64 → 56), split C/D, left shift by 1 or 2, PC-2 (56 → 48) per round',
        'Decryption = same rounds with K₁₆ first — follows from the Feistel structure',
        '4 weak keys, 6 pairs (12) of semi-weak keys, 48 possibly weak keys',
        'Complementation: E(K̄, P̄) = C̄ halves brute-force work; 56-bit key fell to brute force in 1998',
      ],
      diagram: {
        title: 'DES key schedule',
        mermaid: `flowchart TB
  K["64-bit key"] --> PC1["PC-1: drop 8 parity bits<br/>64 → 56"]
  PC1 --> C["C0: 28 bits"]
  PC1 --> D["D0: 28 bits"]
  C --> SC["Left shift 1 or 2<br/>(1 in rounds 1, 2, 9, 16)"]
  D --> SD["Left shift 1 or 2"]
  SC --> PC2["PC-2: 56 → 48"]
  SD --> PC2
  PC2 --> KI["Round key K(i): 48 bits"]
  SC -.->|"C(i) feeds next round"| SC
  SD -.->|"D(i) feeds next round"| SD`,
        hook: '"Drop, split, shift, squeeze": PC-1 drops parity, C and D split 28/28, shift by 1 or 2, PC-2 squeezes 56 to 48. Shifts total 28 over 16 rounds.',
      },
      points: `### Key schedule
1. **PC-1**: 64-bit key → 56 bits (parity bits 8, 16, …, 64 dropped).
2. Split into **C₀, D₀** (28 bits each).
3. Each round: **circular left shift** by **1** (rounds 1, 2, 9, 16) or **2** (others). Total = 28.
4. **PC-2** selects and permutes **48** of the 56 bits → Kᵢ.

### Why DES decryption is the inverse of encryption (PYQ)
1. DES is a Feistel cipher: encryption round i maps (Lᵢ₋₁, Rᵢ₋₁) → (Rᵢ₋₁, Lᵢ₋₁ ⊕ F(Rᵢ₋₁, Kᵢ)).
2. Running the same round with the same Kᵢ on the swapped output gives back (Lᵢ₋₁, Rᵢ₋₁) because **X ⊕ F ⊕ F = X**.
3. IP⁻¹ cancels IP; the 32-bit swap lines the halves up.
4. So feeding the ciphertext with keys **K₁₆ → K₁** returns the plaintext. F is never inverted.

### Weak keys
- **Weak (4)**: all round keys are equal → E_K(E_K(P)) = P.
- **Semi-weak (6 pairs = 12)**: K₁ and K₂ such that E_K₂(E_K₁(P)) = P.
- **Possibly weak (48)**: only 4 distinct round keys.
- Avoid them in key generation — 64 out of 2⁵⁶ keys.

### Complementation property
- **E(K̄, P̄) = C̄** (bar = bitwise complement). Reason: the complements cancel in the XOR with the round key inside F.
- Effect: a chosen-plaintext brute force needs only **2⁵⁵** tries instead of 2⁵⁶.

### Strength / attacks
1. **Brute force**: 2⁵⁶ ≈ 7.2 × 10¹⁶ keys — broken by EFF "Deep Crack" in **1998** (< 3 days).
2. **Differential cryptanalysis**: 2⁴⁷ chosen plaintexts. **Linear cryptanalysis**: 2⁴³ known plaintexts.
3. **Timing attacks** on implementations.
4. Conclusion: use **3DES or AES**.`,
      pyq: [
        { topic: 'DES: decryption inverse / weak keys / complement', asked: [
          ['2022', 'Show that DES decryption is, in fact, the inverse of DES encryption.'],
          ['2019', 'Highlight the difference between a strong key, weak key, semi-weak key and possible weak key.'],
          ['2017', 'Prove that in DES, if the plaintext block and the key are complemented bitwise, the ciphertext is the bitwise complement of the original ciphertext.'],
          ['2019', 'Discuss how chosen-plaintext and known-plaintext attacks are possible in DES.'],
        ] },
        { topic: 'Cryptanalysis / brute force / attack models', asked: [
          ['2025', 'Describe the principle of differential cryptanalysis.'],
          ['2024', 'Write about the importance of linear and differential cryptanalysis.'],
        ] },
      ],
      exam: {
        two: ['What is a weak key in DES?', 'A key for which all 16 round keys are identical, so encrypting twice gives the plaintext back: E_K(E_K(P)) = P. DES has 4 weak keys (and 12 semi-weak keys).'],
        five: [
          'Explain the DES key generation process.',
          '• Diagram PC-1 → C/D → shifts → PC-2\n• Bit counts 64 → 56 → 28+28 → 48\n• Shift schedule 1/2 (rounds 1, 2, 9, 16 shift by 1)\n• 16 subkeys; decryption uses them in reverse\n• Weak keys caution',
        ],
        ten: [
          'Show that DES decryption is the inverse of encryption and discuss the strength of DES.',
          '1. Feistel round equations\n2. Proof for one round (LD = RE, RD = LE ⊕ F ⊕ F)\n3. Role of the swap and IP/IP⁻¹\n4. Strength: 56-bit key and brute force (1998), differential 2⁴⁷, linear 2⁴³, weak keys, complementation\n5. Move to 3DES/AES\n\nExaminer gives marks for: the algebraic proof, all four attack types with numbers, the conclusion.',
        ],
      },
      traps: [
        { mistake: 'Saying DES decryption uses inverse S-boxes', fix: 'No inverse S-boxes exist in DES — Feistel decryption reuses the same F.' },
        { mistake: 'Writing all rounds shift by 2', fix: 'Rounds 1, 2, 9 and 16 shift by 1; the rest by 2 (total 28).' },
        { mistake: 'Calling DES secure today', fix: '56 bits was brute-forced in 1998; use 3DES or AES.' },
      ],
      card: [
        'PC-1 64→56 · C/D 28+28 · shift 1 (rounds 1,2,9,16) or 2 · PC-2 56→48',
        'Decryption = same structure, keys K16…K1 (X ⊕ F ⊕ F = X)',
        'Weak 4 · semi-weak 12 · possibly weak 48',
        'E(K̄, P̄) = C̄ → brute force 2⁵⁵',
        'Attacks: brute force (1998), differential 2⁴⁷, linear 2⁴³',
      ],
      quiz: [
        ['PC-2 produces a round key of:', ['56 bits', '48 bits', '32 bits', '64 bits'], 1, '56 → 48.'],
        ['In rounds 1, 2, 9 and 16 the key halves are shifted by:', ['1 bit', '2 bits', '3 bits', '0 bits'], 0, 'All other rounds shift by 2.'],
        ['DES has how many weak keys?', ['4', '12', '48', '64'], 0, '4 weak, 12 semi-weak.'],
        ['The complementation property reduces brute-force work to:', ['2⁵⁶', '2⁵⁵', '2⁴⁸', '2²⁸'], 1, 'Each test checks two keys.'],
        ['DES decryption uses:', ['Inverse S-boxes', 'The same rounds with subkeys in reverse order', 'A 128-bit key', 'A different F'], 1, 'Feistel property.'],
      ],
    },
    {
      id: 'cns-m4-4',
      title: 'Double DES, Triple DES and Simplified DES',
      summary: 'Why 2DES gives only one extra bit (meet-in-the-middle), how 3DES with two or three keys works, and the S-DES teaching cipher.',
      minutes: 30,
      brief: [
        'Double DES: C = E_K2(E_K1(P)) — meet-in-the-middle cuts it to about 2⁵⁷ work, not 2¹¹²',
        'Triple DES EDE: C = E_K3(D_K2(E_K1(P))); 2-key (K3 = K1) ≈ 112-bit, 3-key 168-bit',
        'EDE (not EEE) so that K1 = K2 = K3 is backward-compatible with single DES',
        'S-DES: 8-bit block, 10-bit key, 2 rounds — a teaching version of DES',
      ],
      diagram: {
        title: 'Triple DES (EDE) and its decryption',
        mermaid: `flowchart LR
  P["P"] --> E1["Encrypt K1"] --> D2["Decrypt K2"] --> E3["Encrypt K3"] --> C["C"]
  C --> D3["Decrypt K3"] --> E2["Encrypt K2"] --> D1["Decrypt K1"] --> P2["P"]`,
        hook: '"E-D-E with K1-K2-K3"; decryption is the mirror "D-E-D with K3-K2-K1". Set all keys equal and it collapses to single DES.',
      },
      points: `### Double DES and meet-in-the-middle
1. C = E(K₂, E(K₁, P)) — looks like a 112-bit key.
2. **Attack (known (P, C) pair)**: encrypt P under all 2⁵⁶ K₁, store the results X; decrypt C under all 2⁵⁶ K₂ and look for a match X.
3. Work ≈ **2 × 2⁵⁶ = 2⁵⁷** (plus 2⁵⁶ memory) → 2DES is barely stronger than DES.

### Triple DES
1. **EDE**: C = E(K₃, D(K₂, E(K₁, P))); P = D(K₁, E(K₂, D(K₃, C))).
2. **Two-key 3DES** (K₃ = K₁): 112-bit key; used in banking (ANSI X9.17, ISO 8732).
3. **Three-key 3DES**: 168-bit key (effective ~112 bits because of meet-in-the-middle).
4. **Why EDE?** With K₁ = K₂ (= K₃) it becomes single DES → old and new systems interoperate.
5. **Strengths**: no practical attack on the 168-bit version, uses well-studied DES. **Weaknesses**: 3× slower, 64-bit block (birthday problems after ~2³² blocks) → replaced by AES.

### Simplified DES (S-DES) — teaching cipher
- **8-bit** block, **10-bit** key, **2 rounds**, subkeys **K1, K2 (8 bits)**.
- Key generation: P10 → split → LS-1 → P8 = K1; LS-2 → P8 = K2.
- Encryption: IP → f_K1 → SW (swap) → f_K2 → IP⁻¹; f uses E/P (4 → 8), XOR, S0 and S1 (4 → 2), P4.
- Decryption: same with K2 first.`,
      extras: [
        table('DES vs 2DES vs 3DES', ['', 'DES', 'Double DES', '3DES (2-key)', '3DES (3-key)'], [
          ['Key bits', '56', '112', '112', '168'],
          ['Real strength', '2⁵⁶', '≈2⁵⁷ (MITM)', '≈2¹¹²', '≈2¹¹²'],
          ['Operations', '1', '2', '3', '3'],
          ['Status', 'Broken', 'Not used', 'Legacy', 'Legacy, being retired'],
        ]),
      ],
      pyq: [
        { topic: 'Triple DES / double DES', asked: [
          ['2024', 'Give the strengths of Triple DES.'],
          ['2026', 'Explain the working of Triple DES with a diagram. Compare it with DES in terms of security.'],
          ['2025', 'Explain in detail about DES and Triple DES.'],
        ] },
        { topic: 'S-DES', asked: [
          ['2025', 'Examine the encryption and decryption processes of Simplified DES (S-DES) in detail, illustrating the results at each step.'],
        ] },
      ],
      exam: {
        two: ['Why is Triple DES used in EDE mode?', 'With K1 = K2 the first two stages cancel, so 3DES with equal keys equals single DES — new 3DES equipment can talk to old DES equipment.'],
        five: [
          'Explain the meet-in-the-middle attack on Double DES.',
          '• 2DES formula\n• Idea: X = E(K₁, P) = D(K₂, C)\n• Step 1 table of 2⁵⁶ encryptions; step 2 decryptions and match\n• Verify with a second (P, C) pair\n• Effort 2⁵⁷ vs expected 2¹¹²',
        ],
        ten: [
          'Explain Double DES and Triple DES with diagrams and compare their security with DES.',
          '1. 2DES diagram and MITM attack with cost\n2. 3DES EDE diagram for encryption and decryption\n3. 2-key vs 3-key variants, key lengths, standards\n4. Why EDE (compatibility)\n5. Comparison table\n6. Limitations: speed, 64-bit block → AES\n\nExaminer gives marks for: both diagrams, MITM cost, the comparison table.',
        ],
      },
      traps: [
        { mistake: 'Claiming Double DES has 112-bit security', fix: 'Meet-in-the-middle brings it down to about 2⁵⁷.' },
        { mistake: 'Writing 3DES as E-E-E', fix: 'The standard is E-D-E (Encrypt-Decrypt-Encrypt).' },
        { mistake: 'Decrypting 3DES with keys in the same order', fix: 'Decryption is D(K₁, E(K₂, D(K₃, C))).' },
      ],
      card: [
        '2DES: MITM → ~2⁵⁷ work, not 2¹¹²',
        '3DES EDE: C = E_K3(D_K2(E_K1(P))); 2-key 112, 3-key 168',
        'EDE so equal keys = single DES (compatibility)',
        'S-DES: 8-bit block, 10-bit key, 2 rounds, K1/K2',
      ],
      quiz: [
        ['The meet-in-the-middle attack on Double DES needs about:', ['2¹¹² operations', '2⁵⁷ operations', '2²⁸ operations', '2¹⁶⁸ operations'], 1, 'Two passes of 2⁵⁶.'],
        ['Triple DES in EDE mode means:', ['Encrypt-Encrypt-Encrypt', 'Encrypt-Decrypt-Encrypt', 'Decrypt-Encrypt-Decrypt', 'Encrypt-Decrypt only'], 1, 'Standard EDE.'],
        ['Two-key 3DES has a key length of:', ['56', '112', '168', '128'], 1, 'K1 and K2.'],
        ['S-DES uses a key of:', ['8 bits', '10 bits', '56 bits', '64 bits'], 1, '10-bit key, 8-bit block.'],
        ['Why was 3DES replaced by AES?', ['It was broken in 1998', 'It is slow and has a 64-bit block', 'It has no key', 'It is a stream cipher'], 1, 'Performance and block size.'],
      ],
    },
  ],
  [
    ['DES block size and number of rounds:', ['64 bits, 16 rounds', '128 bits, 10 rounds', '64 bits, 10 rounds', '56 bits, 16 rounds'], 0, 'Standard parameters.', 'easy'],
    ['In DES, the 32-bit swap happens:', ['Before IP', 'After round 16, before IP⁻¹', 'After every S-box', 'In the key schedule'], 1, 'R16 ‖ L16 then IP⁻¹.', 'medium'],
    ['The only non-linear component of DES is the:', ['Expansion E', 'Permutation P', 'S-boxes', 'IP'], 2, 'Everything else is linear.', 'easy'],
    ['S1(011011) =', ['0101', '1101', '0110', '1110'], 0, 'Row 1, column 13 → 5.', 'hard'],
    ['DES subkeys are:', ['32 bits', '48 bits', '56 bits', '64 bits'], 1, 'PC-2 output.', 'easy'],
    ['A Feistel cipher’s F function:', ['Must be invertible', 'Need not be invertible', 'Must be linear', 'Must use no key'], 1, 'XOR undoes it.', 'medium'],
    ['Diffusion in DES is mainly provided by:', ['S-boxes', 'Permutation P and expansion', 'Parity bits', 'Key schedule'], 1, 'Spreads S-box outputs.', 'medium'],
    ['Avalanche effect means:', ['Small input change → about half the output bits change', 'Output equals input', 'Key grows each round', 'Errors stop at one block'], 0, 'Definition.', 'easy'],
    ['E(K̄, P̄) = C̄ is the DES:', ['Weak key property', 'Complementation property', 'Avalanche property', 'Parity property'], 1, 'Halves brute force.', 'medium'],
    ['DES was publicly brute-forced in:', ['1977', '1998', '2005', '2017'], 1, 'EFF Deep Crack.', 'medium'],
    ['Differential cryptanalysis of full DES needs about:', ['2⁴⁷ chosen plaintexts', '2¹⁰ plaintexts', '2⁵⁶ ciphertexts', '2¹²⁸ keys'], 0, 'Classic figure.', 'hard'],
    ['Number of semi-weak DES keys:', ['4', '6', '12', '48'], 2, '6 pairs.', 'hard'],
    ['Double DES offers about the security of:', ['2¹¹²', '2⁵⁷', '2¹⁶⁸', '2¹²⁸'], 1, 'Meet-in-the-middle.', 'medium'],
    ['3DES decryption with three keys is:', ['E(K1, D(K2, E(K3, C)))', 'D(K1, E(K2, D(K3, C)))', 'D(K3, E(K2, D(K1, C)))', 'E(K3, E(K2, E(K1, C)))'], 1, 'Mirror of EDE.', 'hard'],
    ['A stream cipher differs from a block cipher because it:', ['Uses no key', 'Encrypts one bit/byte at a time', 'Always uses 64-bit blocks', 'Cannot be fast'], 1, 'Definition.', 'easy'],
    ['Which is NOT a Feistel design parameter?', ['Block size', 'Number of rounds', 'Round function', 'Radix-64 encoding'], 3, 'Radix-64 is PGP.', 'easy'],
    ['The DES key schedule drops parity bits using:', ['PC-1', 'PC-2', 'IP', 'E'], 0, 'PC-1: 64 → 56.', 'medium'],
    ['S-DES has a block size of:', ['8 bits', '10 bits', '16 bits', '64 bits'], 0, '8-bit block, 10-bit key.', 'medium'],
  ]
);
