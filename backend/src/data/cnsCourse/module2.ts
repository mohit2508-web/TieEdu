// Module 2 — Classical Ciphers (Term 1)
// Every worked example was computed by script before it was written here.
import { cnsModule } from './helpers';
import { table } from '../nineBlocks';

export const module2 = cnsModule(
  2,
  'Classical Ciphers',
  'Caesar, additive, multiplicative, affine, monoalphabetic, Playfair, Hill, Vigenère, one-time pad, rail fence and columnar transposition — with every numerical done by hand — plus cryptanalysis types and steganography.',
  [
    {
      id: 'cns-m2-1',
      title: 'Caesar, Additive, Multiplicative, Affine and Monoalphabetic Ciphers',
      summary: 'Shift and multiply letters mod 26, count the keys, and see why frequency analysis breaks every monoalphabetic cipher.',
      minutes: 30,
      brief: [
        'Letters become numbers: A=0, B=1, … Z=25; all arithmetic is mod 26',
        'Caesar/additive: C = (P + k) mod 26 → only 25 useful keys → brute force',
        'Multiplicative: C = (P × k) mod 26, k must have an inverse → 12 keys',
        'Affine: C = (a·P + b) mod 26 → 12 × 26 = 312 keys',
        'General monoalphabetic: any permutation → 26! ≈ 4 × 10²⁶ keys, but broken by letter frequency',
      ],
      diagram: {
        title: 'Substitution: one plaintext letter → one ciphertext letter',
        mermaid: `flowchart LR
  P["Plaintext letter P<br/>(A=0 … Z=25)"] --> E["C = (a·P + b) mod 26"]
  E --> C["Ciphertext letter C"]
  C --> D["P = a⁻¹·(C − b) mod 26"]
  D --> P2["Plaintext letter P"]
  K["Key (a, b)<br/>a=1 → Caesar/additive<br/>b=0 → multiplicative"] -.-> E
  K -.-> D`,
        hook: 'One formula covers three ciphers: C = aP + b. Set a = 1 → additive (Caesar when b = 3). Set b = 0 → multiplicative. Keep both → affine.',
      },
      points: `### Additive (shift) cipher — Caesar is the special case k = 3
1. Encrypt: **C = (P + k) mod 26**
2. Decrypt: **P = (C − k) mod 26**
3. Key space: 26 (25 useful) → try all → **brute force breaks it**.

### Multiplicative cipher
1. Encrypt: **C = (P × k) mod 26**; decrypt with **k⁻¹ mod 26**.
2. k must satisfy **gcd(k, 26) = 1** → k ∈ {1, 3, 5, 7, 9, 11, 15, 17, 19, 21, 23, 25} → **12 keys**.

### Affine cipher
1. Encrypt: **C = (a·P + b) mod 26**; decrypt: **P = a⁻¹(C − b) mod 26**.
2. Keys = 12 choices of a × 26 choices of b = **312** (311 non-trivial).

### Monoalphabetic cipher
1. Key = any rearrangement of the alphabet → **26! ≈ 4 × 10²⁶ keys** (brute force impossible).
2. **Broken by frequency analysis:** E, T, A, O, I, N are most common in English; digrams TH, HE, IN; trigrams THE, AND.
3. Every **monoalphabetic** cipher keeps the frequency pattern; **polyalphabetic** ciphers (Vigenère) flatten it.`,
      extras: [
        table('Inverses mod 26 (memorise — needed for multiplicative, affine and Hill)', ['k', '1', '3', '5', '7', '9', '11', '15', '17', '19', '21', '23', '25'], [
          ['k⁻¹', '1', '9', '21', '15', '3', '19', '7', '23', '11', '5', '17', '25'],
        ]),
      ],
      worked: {
        title: 'Additive cipher (real PYQ): encrypt "this is an exercise" with key 20, then decrypt',
        problem: 'Plaintext THISISANEXERCISE (spaces dropped), key k = 20.',
        steps: [
          { title: 'Convert letters to numbers', desc: 'T=19 H=7 I=8 S=18 I=8 S=18 A=0 N=13 E=4 X=23 E=4 R=17 C=2 I=8 S=18 E=4' },
          { title: 'Add 20, take mod 26', desc: 'T: 39 mod 26 = 13 → N · H: 27 → 1 → B · I: 28 → 2 → C · S: 38 → 12 → M · A: 20 → U · N: 33 → 7 → H · E: 24 → Y · X: 43 → 17 → R · R: 37 → 11 → L · C: 22 → W' },
          { title: 'Write the ciphertext', desc: 'NBCMCMUHYRYLWCMY' },
          { title: 'Decrypt', desc: 'Subtract 20 (same as adding 6) mod 26 from each letter → THISISANEXERCISE. ✔' },
        ],
        solution: 'Ciphertext = NBCMCMUHYRYLWCMY. With the multiplicative cipher, key 15, the same plaintext gives ZBQKQKANIHIVEQKI (decrypt with 15⁻¹ = 7).',
      },
      pyq: [
        { topic: 'Caesar / additive / affine / Vigenere / mono-poly', asked: [
          ['2024', 'Apply Caesar cipher with k = 5 and decrypt "YMJTYMJWXNIJTKXNQJSHJ".'],
          ['2020', 'What is a monoalphabetic cipher? How does it differ from the Caesar cipher? Encrypt "this is an exercise" using the additive cipher with key 20 and decrypt it.'],
          ['2019', 'Encrypt "This is an exercise" using (i) additive cipher with key 20 (ii) multiplicative cipher with key 15.'],
          ['2018', 'How many one-to-one affine Caesar ciphers are there for 26 alphabets?'],
          ['2022', 'How much key space is available when a monoalphabetic substitution cipher is used?'],
        ] },
        { topic: 'Substitution & classical techniques (theory)', asked: [
          ['2023', 'List and explain the various substitution cipher techniques with suitable examples.'],
          ['2024', 'Demonstrate the process of classical cryptosystems and its types.'],
          ['2026', 'Explain classical encryption techniques: substitution and transposition ciphers with examples.'],
          ['2025', 'Write the role of classical encryption techniques to secure data, with steps.'],
        ] },
      ],
      exam: {
        two: ['Decrypt "YMJ" (Caesar, k = 5).', 'P = (C − 5) mod 26: Y(24)→19 T, M(12)→7 H, J(9)→4 E → "THE". The full PYQ text decrypts to THE OTHER SIDE OF SILENCE.'],
        five: [
          'Explain the affine cipher and find its key space.',
          '• Formula C = (aP + b) mod 26, P = a⁻¹(C − b) mod 26\n• Condition gcd(a, 26) = 1 → 12 values of a\n• b any of 26 → 12 × 26 = 312 keys\n• One worked letter (e.g. a = 5, b = 8: A → 8 = I)\n• Weakness: small key space + monoalphabetic → frequency analysis',
        ],
        ten: [
          'Explain monoalphabetic substitution ciphers with examples. How are they broken?',
          '1. Definition: each plaintext letter always maps to the same ciphertext letter\n2. Additive/Caesar with formula + small example\n3. Multiplicative + affine with formulas and key counts (25, 12, 312)\n4. General monoalphabetic: key space 26!\n5. Cryptanalysis: brute force for small key spaces; frequency analysis (E, T, A…; TH, THE) for 26!\n6. Conclusion: need polyalphabetic or transposition to hide frequencies\n\nExaminer gives marks for: formulas, key-space numbers, one solved example, the frequency-analysis argument.',
        ],
      },
      traps: [
        { mistake: 'Using key 0 or forgetting the mod when the sum passes 25', fix: 'Always reduce: T (19) + 20 = 39 → 39 − 26 = 13 → N.' },
        { mistake: 'Choosing an even multiplicative key such as 2 or 13', fix: 'k must be coprime with 26, or two letters collide and decryption is impossible.' },
        { mistake: 'Saying 26! keys makes the monoalphabetic cipher secure', fix: 'A big key space is not enough — letter frequencies survive and break it.' },
      ],
      card: [
        'A=0 … Z=25, everything mod 26',
        'Additive C = P + k (25 keys) · multiplicative C = P·k (12 keys) · affine C = aP + b (312 keys)',
        'Monoalphabetic: 26! keys, broken by frequency analysis',
        'Inverses mod 26: 3↔9, 5↔21, 7↔15, 11↔19, 17↔23, 25↔25',
      ],
      quiz: [
        ['Caesar cipher with k = 3 encrypts "ANNA" to:', ['DQQD', 'BOOB', 'XKKX', 'DQQA'], 0, 'A+3 = D, N+3 = Q.'],
        ['How many valid keys does the multiplicative cipher mod 26 have?', ['26', '25', '12', '13'], 2, 'Only the 12 numbers coprime to 26 have inverses.'],
        ['The key space of the affine cipher is:', ['26', '312', '26!', '676'], 1, '12 × 26 = 312.'],
        ['15⁻¹ mod 26 is:', ['7', '11', '19', '9'], 0, '15 × 7 = 105 = 4 × 26 + 1.'],
        ['A monoalphabetic cipher is mainly broken by:', ['Brute force over 26! keys', 'Frequency analysis', 'Factoring', 'Birthday attack'], 1, 'Letter frequencies survive substitution.'],
      ],
    },
    {
      id: 'cns-m2-2',
      title: 'Playfair Cipher',
      summary: 'Build the 5×5 key square, split into digraphs and apply the three rules — the classical numerical asked most often.',
      minutes: 30,
      brief: [
        'Encrypts two letters (a digraph) at a time using a 5×5 key square',
        'I and J share one cell; repeated letters in a pair are split with filler X',
        'Same row → right · same column → below · rectangle → swap columns',
        'Stronger than monoalphabetic (676 digraphs) but still breakable',
      ],
      diagram: {
        title: 'Playfair encryption, step by step',
        mermaid: `flowchart TB
  K["Keyword (e.g. MONARCHY)"] --> M["5×5 square: keyword letters first<br/>(no repeats), then rest of alphabet, I/J together"]
  P["Plaintext"] --> S["Split into pairs<br/>double letter → insert X<br/>odd length → add X"]
  M --> R{"Where are the 2 letters?"}
  S --> R
  R -->|same row| R1["Take letter to the RIGHT<br/>(wrap around)"]
  R -->|same column| R2["Take letter BELOW<br/>(wrap around)"]
  R -->|different row and column| R3["Rectangle: take letter in<br/>own row, other's column"]`,
        hook: '"Row → Right, Column → Down, Box → Swap corners." Decryption is the mirror: left, up, same corners.',
      },
      points: `### Building the key square
1. Write the keyword letters left to right, **skipping repeats**.
2. Fill the remaining letters in order; **I and J share one cell**.

### Preparing the plaintext
1. Remove spaces, change J to I.
2. Split into **pairs**. If both letters of a pair are the same, insert **X** between them (BALLOON → BA LX LO ON).
3. If one letter is left at the end, add **X**.

### The three rules (encryption)
1. **Same row** → each letter becomes the one to its **right** (wrap to the start).
2. **Same column** → each letter becomes the one **below** (wrap to the top).
3. **Rectangle** → each letter becomes the letter **in its own row, in the other letter's column**.

### Strength and weakness (asked as "drawbacks")
- 25 × 25 = **676 digraphs** → single-letter frequency analysis fails.
- But **digraph frequencies** remain, a few hundred letters of ciphertext are enough to break it.
- A pair and its reverse (AB / BA) encrypt to reversed ciphertexts — a pattern attackers use.`,
      extras: [
        table('Key square for MONARCHY', ['', '1', '2', '3', '4', '5'], [
          ['Row 1', 'M', 'O', 'N', 'A', 'R'],
          ['Row 2', 'C', 'H', 'Y', 'B', 'D'],
          ['Row 3', 'E', 'F', 'G', 'I/J', 'K'],
          ['Row 4', 'L', 'P', 'Q', 'S', 'T'],
          ['Row 5', 'U', 'V', 'W', 'X', 'Z'],
        ]),
      ],
      worked: {
        title: 'Encrypt "INSTRUMENTS" with keyword MONARCHY',
        problem: 'Key square as in the table above.',
        steps: [
          { title: 'Make pairs', desc: 'IN ST RU ME NT SX (odd length → add X)' },
          { title: 'IN', desc: 'I (row 3, col 4), N (row 1, col 3) → rectangle → I takes its row, N\'s column = G; N takes its row, I\'s column = A → GA' },
          { title: 'ST', desc: 'S (4,4), T (4,5) → same row → right of S = T, right of T = L (wrap) → TL' },
          { title: 'RU', desc: 'R (1,5), U (5,1) → rectangle → M, Z → MZ' },
          { title: 'ME', desc: 'M (1,1), E (3,1) → same column → below M = C, below E = L → CL' },
          { title: 'NT', desc: 'N (1,3), T (4,5) → rectangle → R, Q → RQ' },
          { title: 'SX', desc: 'S (4,4), X (5,4) → same column → below S = X, below X = A (wrap) → XA' },
        ],
        solution: 'Ciphertext: GA TL MZ CL RQ XA → GATLMZCLRQXA. (Second PYQ: "ALGORITHM" with key PLAYFAIR gives YA OV BR QM KZ.)',
      },
      pyq: [
        { topic: 'Playfair cipher', asked: [
          ['2025', 'Encrypt "SRISAIRAMINSTITUTIONS" using Playfair with keyword MONARCHY.'],
          ['2025', 'Construct a 5×5 key matrix for the keyword "communication" using the Playfair method.'],
          ['2022', 'Using Playfair, encrypt "BTECH FIFTH SEMESTER" with key "CRYPTOGRAPHY".'],
          ['2022', 'What are the drawbacks of a Playfair cipher?'],
          ['2021', 'Encrypt "SWARAJ IS MY BIRTH RIGHT" with keyword MONARCHY.'],
        ] },
      ],
      exam: {
        two: ['Why does Playfair insert X between repeated letters?', 'A digraph with the same letter twice has no rule (same row and same column at once), so a filler X splits the pair, e.g. LL → LX L….'],
        five: [
          'State the Playfair rules and the drawbacks of Playfair.',
          '• Key square construction (I/J share)\n• Plaintext preparation (pairs, filler X)\n• Three rules: row-right, column-down, rectangle\n• Drawbacks: digraph frequency survives, AB/BA reversal pattern, I/J ambiguity, fixed filler letters\n• Show the square for the given key',
        ],
        ten: [
          'Encrypt a given message with Playfair (e.g. "SWARAJ IS MY BIRTH RIGHT", key MONARCHY) and explain each step.',
          '1. Draw the full 5×5 square\n2. Write the pairs (SW AR AI IS MY BI RT HR IG HT)\n3. For each pair, name the rule used (row / column / rectangle)\n4. Ciphertext: QX RM BS SX NC IS DZ DO KI DP\n5. Show decryption of one pair to prove it reverses\n6. Two drawbacks\n\nExaminer gives marks for: correct square, correct pairs, rule named for each pair, final ciphertext.',
        ],
      },
      traps: [
        { mistake: 'Forgetting to merge I and J — the square ends up with 26 letters', fix: 'Write "I/J" in one cell and change every J in the plaintext to I.' },
        { mistake: 'Going left for the same-row rule during encryption', fix: 'Encryption: right and down. Decryption: left and up.' },
        { mistake: 'Splitting the whole word first and only then checking doubles', fix: 'Pair letters one by one; a double inside a pair gets an X and the second letter starts the next pair.' },
      ],
      card: [
        '5×5 square: keyword (no repeats) + rest of alphabet, I/J together',
        'Pairs; double letter → X; odd end → X',
        'Row → right · column → down · rectangle → own row, other column',
        'INSTRUMENTS / MONARCHY → GATLMZCLRQXA',
      ],
      quiz: [
        ['In Playfair, two letters in the same row are replaced by:', ['The letters below them', 'The letters to their right', 'The letters to their left', 'Their mirror letters'], 1, 'Same row → right (encryption).'],
        ['With the MONARCHY square, "ME" encrypts to:', ['CL', 'LC', 'EM', 'CE'], 0, 'Same column → letter below each: M→C, E→L.'],
        ['Why do I and J share one cell?', ['They sound similar', 'A 5×5 square holds only 25 letters', 'J is never used', 'To add confusion'], 1, '26 letters must fit 25 cells.'],
        ['"BALLOON" is split into pairs as:', ['BA LL OO N', 'BA LX LO ON', 'BA LL ON OX', 'BAL LOON'], 1, 'LL → LX, then LO, ON.'],
        ['The main weakness of Playfair is that:', ['It has only 25 keys', 'Digraph frequencies survive in the ciphertext', 'It needs a computer', 'It cannot encrypt X'], 1, 'Frequency analysis on pairs still works.'],
      ],
    },
    {
      id: 'cns-m2-3',
      title: 'Hill, Vigenère and One-Time Pad',
      summary: 'Matrix encryption with the key inverse mod 26, the polyalphabetic Vigenère cipher, and the only provably unbreakable cipher.',
      minutes: 35,
      brief: [
        'Hill: C = K·P mod 26 on blocks of m letters; decrypt with K⁻¹ mod 26',
        'K⁻¹ exists only if gcd(det K, 26) = 1',
        'Vigenère: Cᵢ = (Pᵢ + Kᵢ) mod 26 with a repeating keyword — polyalphabetic',
        'One-time pad: random key as long as the message, used once → perfect secrecy',
      ],
      diagram: {
        title: 'Hill cipher (2×2) encryption and decryption',
        mermaid: `flowchart LR
  P["Plaintext pair<br/>[p1, p2]"] --> E["C = K × P mod 26"]
  K["Key matrix K<br/>[[3,3],[2,5]]"] --> E
  E --> C["Ciphertext pair"]
  K --> I["K⁻¹ = det⁻¹ × adj(K) mod 26"]
  C --> D["P = K⁻¹ × C mod 26"]
  I --> D
  D --> P2["Plaintext pair"]`,
        hook: 'Hill inverse in 4 moves: "det, det-inverse, swap-and-negate, multiply" — then reduce every entry mod 26.',
      },
      points: `### Hill cipher (2 × 2)
1. Write the key as matrix **K** and the plaintext as column pairs **P**.
2. Encrypt: **C = K·P mod 26**.
3. Inverse: det = ad − bc → **det⁻¹ mod 26** → adj = [[d, −b], [−c, a]] → **K⁻¹ = det⁻¹ · adj mod 26**.
4. Decrypt: **P = K⁻¹·C mod 26**.
5. Strength: hides single-letter frequency. Weakness: **known-plaintext attack** recovers K with m pairs.

### Vigenère cipher (polyalphabetic)
1. Repeat the keyword under the plaintext.
2. **Cᵢ = (Pᵢ + Kᵢ) mod 26**, **Pᵢ = (Cᵢ − Kᵢ) mod 26**.
3. The same letter encrypts differently at different positions → frequencies flatten.
4. Broken by finding the key length (Kasiski test: repeated ciphertext sequences) and then solving each column as a Caesar cipher.

### Vernam / one-time pad
1. Vernam: **Cᵢ = Pᵢ ⊕ Kᵢ** (bits).
2. One-time pad: key **truly random, as long as the message, never reused** → **perfect secrecy** (Shannon).
3. Problems (asked as 2 marks): generating huge random keys, and **distributing/protecting** them.`,
      worked: {
        title: 'Hill cipher: encrypt "HELP" with K = [[3, 3], [2, 5]] and decrypt it',
        problem: 'H=7, E=4, L=11, P=15.',
        steps: [
          { title: 'First pair HE = [7, 4]', desc: 'Row 1: 3·7 + 3·4 = 33 → 33 mod 26 = 7 → H. Row 2: 2·7 + 5·4 = 34 → 8 → I. → HI' },
          { title: 'Second pair LP = [11, 15]', desc: 'Row 1: 3·11 + 3·15 = 78 → 0 → A. Row 2: 2·11 + 5·15 = 97 → 19 → T. → AT' },
          { title: 'Ciphertext', desc: 'HIAT' },
          { title: 'Determinant', desc: 'det = 3·5 − 3·2 = 9; gcd(9, 26) = 1 so K is invertible; 9⁻¹ mod 26 = 3 (9 × 3 = 27 ≡ 1).' },
          { title: 'Inverse', desc: 'adj = [[5, −3], [−2, 3]] → × 3 = [[15, −9], [−6, 9]] → mod 26 = [[15, 17], [20, 9]] = K⁻¹' },
          { title: 'Check', desc: 'K⁻¹ × [7, 8] (HI): 15·7 + 17·8 = 241 → 7 = H; 20·7 + 9·8 = 212 → 4 = E ✔' },
        ],
        solution: 'HELP → HIAT, and K⁻¹ = [[15, 17], [20, 9]] brings it back. Vigenère PYQ: "EXPLANATION" with key "LEG" → PBVWETLXOZR.',
      },
      pyq: [
        { topic: 'Hill cipher', asked: [
          ['2024', 'Illustrate the Hill cipher and encrypt "PAY" with the 3×3 key [[17,17,5],[21,18,21],[2,2,19]]; show decryption.'],
          ['2021', 'Demonstrate encryption and decryption in the Hill cipher for m = "sh" and key = "hill".'],
          ['2017', 'The Hill cipher uses key K11 = 3, K12 = 2, K21 = 5, K22 = 7. Obtain the decryption key.'],
        ] },
        { topic: 'Caesar / additive / affine / Vigenere / mono-poly', asked: [
          ['2024', 'Apply the Vigenère cipher and encrypt "explanation" using the key "leg".'],
          ['2020', 'Encrypt "tobeornottobe" using the Vigenère cipher with key "NOW".'],
          ['2022', 'Differentiate between monoalphabetic and polyalphabetic ciphers with an example of each.'],
          ['2017', 'Discuss any two problems with the one-time pad.'],
        ] },
      ],
      exam: {
        two: ['Why is the one-time pad unbreakable, and why is it not used widely?', 'A truly random key as long as the message and used once makes every plaintext equally likely (perfect secrecy). It is impractical because huge random keys must be generated and securely distributed for every message.'],
        five: [
          'Encrypt "EXPLANATION" with the Vigenère key "LEG".',
          '• Write key under text: L E G L E G L E G L E\n• Add mod 26 letter by letter (E4+L11 = 15 P, X23+E4 = 27→1 B, P15+G6 = 21 V …)\n• Ciphertext PBVWETLXOZR\n• One line: polyalphabetic, so the two Ns encrypt differently',
        ],
        ten: [
          'Explain the Hill cipher. Encrypt "HELP" with K = [[3,3],[2,5]] and show decryption.',
          '1. Definition: linear algebra cipher, block of m letters, C = KP mod 26\n2. Condition for the key (det coprime to 26)\n3. Encryption of both pairs → HIAT\n4. det = 9, det⁻¹ = 3, adjoint, K⁻¹ = [[15,17],[20,9]]\n5. Decryption → HELP\n6. Strength (hides frequencies) and weakness (known-plaintext attack)\n\nExaminer gives marks for: matrix multiplication shown, inverse steps, verification, the weakness.',
        ],
      },
      traps: [
        { mistake: 'Taking a normal fraction 1/det instead of the inverse mod 26', fix: 'Find x with det·x ≡ 1 (mod 26) — e.g. 9 × 3 = 27 ≡ 1, so 9⁻¹ = 3.' },
        { mistake: 'Leaving negative entries such as −9 in K⁻¹', fix: 'Add 26: −9 → 17, −6 → 20.' },
        { mistake: 'Calling Vigenère monoalphabetic', fix: 'It is polyalphabetic: the shift changes with each key letter.' },
      ],
      card: [
        'Hill: C = KP mod 26; K⁻¹ = det⁻¹·adj mod 26; det must be coprime to 26',
        'HELP + [[3,3],[2,5]] → HIAT; K⁻¹ = [[15,17],[20,9]]',
        'Vigenère: Cᵢ = Pᵢ + Kᵢ mod 26 (polyalphabetic); EXPLANATION / LEG → PBVWETLXOZR',
        'One-time pad = random key, message length, used once → perfect secrecy; key distribution is the problem',
      ],
      quiz: [
        ['A Hill key matrix is usable only if:', ['Its determinant is even', 'gcd(det K, 26) = 1', 'It is symmetric', 'All entries are prime'], 1, 'Otherwise no inverse mod 26 exists.'],
        ['For K = [[3,3],[2,5]], det⁻¹ mod 26 is:', ['9', '3', '15', '1'], 1, 'det = 9 and 9 × 3 = 27 ≡ 1.'],
        ['Vigenère is a:', ['Transposition cipher', 'Monoalphabetic cipher', 'Polyalphabetic cipher', 'Block cipher'], 2, 'Each key letter gives a different shift.'],
        ['E (4) + L (11) in Vigenère gives:', ['O', 'P', 'Q', 'N'], 1, '15 = P.'],
        ['The one-time pad loses its perfect secrecy when:', ['The key is random', 'The key is reused', 'The message is short', 'XOR is used'], 1, 'Reuse lets C1 ⊕ C2 = P1 ⊕ P2 leak information.'],
      ],
    },
    {
      id: 'cns-m2-4',
      title: 'Transposition, Cryptanalysis Types and Steganography',
      summary: 'Rail fence and columnar transposition, substitution vs transposition, the five attack models, and how steganography differs from cryptography.',
      minutes: 30,
      brief: [
        'Transposition keeps the letters but changes their order — frequencies are unchanged',
        'Rail fence: write in a zigzag on n rails, read row by row',
        'Columnar: write in rows under the key, read columns in key order',
        'Attack models: ciphertext-only, known-plaintext, chosen-plaintext, chosen-ciphertext, chosen-text',
        'Steganography hides that a message exists; cryptography hides what it says',
      ],
      diagram: {
        title: 'Rail fence with 3 rails — "SAVETHEKINGFROMATTACK"',
        mermaid: `flowchart TB
  R1["Rail 1: S . . . T . . . I . . . R . . . T . . . K → STIRTK"]
  R2["Rail 2: . A . E . H . K . N . F . O . A . T . C . → AEHKNFOATC"]
  R3["Rail 3: . . V . . . E . . . G . . . M . . . A . . → VEGMA"]
  R1 --> OUT["Read rails in order: STIRTKAEHKNFOATCVEGMA"]
  R2 --> OUT
  R3 --> OUT`,
        hook: 'Zigzag down–up–down, then read like a book, rail by rail. Count check: 6 + 10 + 5 = 21 letters in, 21 out.',
      },
      points: `### Rail fence
1. Write the plaintext diagonally down and up across **n rails**.
2. Read each rail left to right, rail 1 first.
3. Two rails: letters at even positions, then odd positions (HELLOWORLD → **HLOOLELWRD**).

### Columnar (row) transposition
1. Write the plaintext row by row under the numeric key; pad the last row with X.
2. Read **columns in the order 1, 2, 3 … of the key**.
3. **Double transposition** (do it twice) is much stronger.

### Substitution vs transposition
| | Substitution | Transposition |
|---|---|---|
| Changes | letters | positions |
| Letter frequency | changes | **unchanged** |
| Example | Caesar, Playfair | Rail fence, columnar |

### Cryptanalysis — what the attacker has
1. **Ciphertext only** — only C (hardest for the attacker).
2. **Known plaintext** — some (P, C) pairs.
3. **Chosen plaintext** — can get any P encrypted.
4. **Chosen ciphertext** — can get any C decrypted.
5. **Chosen text** — both.
- **Brute force** = try every key; on average half the key space.
- **Unconditionally secure** (OTP) vs **computationally secure** (cost or time to break > value or lifetime of the data).

### Steganography
- Hides the **existence** of the message: least-significant-bit (LSB) in images, invisible ink, character marking, pin punctures.
- Weakness: once the method is known, the message is exposed — so encrypt first, then hide.`,
      worked: {
        title: 'Columnar transposition (textbook PYQ): "attack postponed until two am", key 4 3 1 2 5 6 7',
        problem: 'Write in rows of 7 under the key, read columns in key order.',
        steps: [
          { title: 'Rows', desc: 'ATTACKP / OSTPONE / DUNTILT / WOAMXXX (pad with X)' },
          { title: 'Column marked 1 (3rd column)', desc: 'T T N A' },
          { title: 'Column 2 (4th)', desc: 'A P T M' },
          { title: 'Column 3 (2nd)', desc: 'T S U O' },
          { title: 'Column 4 (1st)', desc: 'A O D W' },
          { title: 'Columns 5, 6, 7', desc: 'C O I X · K N L X · P E T X' },
        ],
        solution: 'Ciphertext: TTNAAPTMTSUOAODWCOIXKNLXPETX. Rail fence PYQ: "SAVETHEKINGFROMATTACK" with 3 rails → STIRTKAEHKNFOATCVEGMA.',
      },
      pyq: [
        { topic: 'Transposition: rail fence / columnar', asked: [
          ['2025', 'Apply the rail fence technique to "Savethekingfromattack" with n = 3.'],
          ['2024', 'Apply column and row transposition to "attack postponed until two am" (key 3 4 2 1 5 6 7); find the decryption keys.'],
          ['2023', 'Explain any two transposition techniques with an example each.'],
          ['2021', 'Convert "CRYPTOGRAPHY" into ciphertext using the rail fence technique.'],
        ] },
        { topic: 'Steganography', asked: [
          ['2024', 'Define steganography with example.'],
          ['2024', 'What is steganography? Briefly examine any three techniques.'],
          ['2022', 'How is steganography different from cryptography?'],
        ] },
        { topic: 'Cryptanalysis / brute force / attack models', asked: [
          ['2024', 'Explain cryptanalysis.'],
          ['2021', 'Describe a brute-force search and its cryptographic relevance.'],
          ['2018', 'Differentiate between chosen-ciphertext and chosen-plaintext attacks.'],
        ] },
      ],
      exam: {
        two: ['Differentiate steganography and cryptography.', 'Cryptography makes the message unreadable but its existence is visible; steganography hides the existence of the message (e.g. LSB of an image). They are often combined: encrypt, then hide.'],
        five: [
          'Compare substitution and transposition techniques.',
          '• Definition of each\n• Substitution changes letters; transposition changes order\n• Frequency: changed vs unchanged\n• Examples: Caesar/Playfair vs rail fence/columnar\n• Product cipher combines both (basis of DES/AES)',
        ],
        ten: [
          'Explain the types of cryptanalytic attacks and the brute-force attack.',
          '1. Cryptanalysis vs brute force\n2. Five attack models in a table: what the attacker knows, example\n3. Which is the weakest / strongest position for the attacker\n4. Brute force: average 2ᵏ⁻¹ trials for a k-bit key; time table idea (56-bit vs 128-bit)\n5. Unconditional vs computational security\n\nExaminer gives marks for: all five models, brute-force effort, the two security definitions.',
        ],
      },
      traps: [
        { mistake: 'Saying transposition changes letter frequencies', fix: 'It only moves letters, so the frequency count is identical to the plaintext — a clue cryptanalysts use.' },
        { mistake: 'Losing letters in rail fence', fix: 'Count: the rails\' lengths must add up to the message length.' },
        { mistake: 'Calling steganography a kind of encryption', fix: 'It hides existence, not meaning.' },
      ],
      card: [
        'Rail fence: zigzag, read rail by rail · columnar: read columns in key order',
        'Transposition keeps frequencies; substitution changes them',
        'Attack models: ciphertext-only < known-plaintext < chosen-plaintext / chosen-ciphertext < chosen-text',
        'Steganography hides existence (LSB, invisible ink); encrypt then hide',
      ],
      quiz: [
        ['"HELLOWORLD" with a 2-rail fence becomes:', ['HLOOLELWRD', 'HELOWORLD', 'HWEOLLRLOD', 'DLROWOLLEH'], 0, 'Even positions HLOOL, then odd ELWRD.'],
        ['Which property does a transposition cipher keep?', ['Letter frequencies', 'Letter positions', 'Word lengths', 'Nothing'], 0, 'Same letters, new order.'],
        ['An attacker who can get chosen plaintexts encrypted is mounting a:', ['Ciphertext-only attack', 'Chosen-plaintext attack', 'Known-plaintext attack', 'Replay attack'], 1, 'By definition.'],
        ['LSB hiding in an image is an example of:', ['Encryption', 'Steganography', 'Hashing', 'Transposition'], 1, 'It hides the existence of data.'],
        ['A cipher is computationally secure when:', ['It can never be broken', 'Breaking it costs more than the data is worth or takes longer than its useful life', 'It uses XOR', 'Its key is public'], 1, 'Standard definition.'],
      ],
    },
  ],
  [
    ['Caesar with k = 5 decrypts "YMJ" to:', ['THE', 'TOP', 'DRO', 'BIG'], 0, 'Subtract 5 from each letter.', 'easy'],
    ['Number of possible keys in a general monoalphabetic cipher:', ['26', '312', '26!', '2²⁶'], 2, 'Any permutation of 26 letters.', 'easy'],
    ['Which multiplicative key is INVALID mod 26?', ['5', '7', '13', '25'], 2, 'gcd(13, 26) = 13 ≠ 1.', 'medium'],
    ['7⁻¹ mod 26 =', ['15', '11', '19', '3'], 0, '7 × 15 = 105 = 4·26 + 1.', 'medium'],
    ['In the MONARCHY Playfair square, "ST" encrypts to:', ['TL', 'TS', 'LT', 'QX'], 0, 'Same row: S→T, T→L (wrap).', 'medium'],
    ['In Playfair, letters in different rows and columns are replaced using the:', ['Right neighbour', 'Lower neighbour', 'Rectangle (opposite corners in the same row)', 'Diagonal'], 2, 'Rectangle rule.', 'easy'],
    ['Hill: C = K·P mod 26. With K = [[3,3],[2,5]], "HE" becomes:', ['HI', 'IH', 'AT', 'HE'], 0, '33 → 7 (H), 34 → 8 (I).', 'medium'],
    ['The Hill key [[2,4],[1,3]] has det 2. It is:', ['Usable', 'Not usable — 2 has no inverse mod 26', 'Usable only for even text', 'Usable with filler X'], 1, 'gcd(2, 26) = 2.', 'hard'],
    ['Vigenère is broken by first finding:', ['The prime factors', 'The key length (Kasiski test)', 'The S-box', 'The IV'], 1, 'Then each column is a Caesar cipher.', 'medium'],
    ['The one-time pad offers:', ['Computational security', 'Perfect (unconditional) secrecy if the key is random, as long as the message and used once', 'No security', 'Only integrity'], 1, 'Shannon\'s perfect secrecy.', 'easy'],
    ['"SAVETHEKINGFROMATTACK" on 3 rails starts with:', ['STIRTK', 'SAVETH', 'AEHKNF', 'VEGMA'], 0, 'Rail 1 is read first: S T I R T K.', 'medium'],
    ['Transposition ciphers can be spotted because:', ['Letter frequencies match normal English', 'The ciphertext has no vowels', 'They use numbers', 'They are always longer'], 0, 'Only order changes.', 'medium'],
    ['Which attack model gives the attacker the LEAST information?', ['Chosen-text', 'Chosen-plaintext', 'Known-plaintext', 'Ciphertext-only'], 3, 'Only ciphertext is available.', 'easy'],
    ['Hiding a message in the least significant bits of an image is:', ['Encryption', 'Steganography', 'Hashing', 'Compression'], 1, 'Hides existence.', 'easy'],
    ['Affine cipher key space (excluding nothing) is:', ['26', '312', '12', '676'], 1, '12 × 26.', 'medium'],
    ['A Playfair pair "LL" is handled by:', ['Leaving it', 'Inserting X: LX L…', 'Dropping one L', 'Using J'], 1, 'Filler X splits doubles.', 'easy'],
    ['Brute force on a k-bit key needs on average:', ['k tries', '2ᵏ tries', '2ᵏ⁻¹ tries', 'k² tries'], 2, 'Half the key space on average.', 'hard'],
    ['Polyalphabetic ciphers are stronger than monoalphabetic because:', ['They use longer alphabets', 'One plaintext letter maps to different ciphertext letters, flattening frequencies', 'They use primes', 'They are faster'], 1, 'Frequency analysis is defeated.', 'medium'],
  ]
);
