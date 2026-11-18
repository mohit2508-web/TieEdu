// Module 10 — Public-Key Cryptography & RSA (Term 2, slides 29–39). All numbers verified by script.
import { cnsModule } from './helpers';
import { table } from '../nineBlocks';

export const module10 = cnsModule(
  10,
  'Public-Key Cryptography & RSA',
  'Public-key ingredients, encryption vs authentication with key pairs, the RSA algorithm with every PYQ numerical solved, fast modular exponentiation, and the attacks on RSA.',
  [
    {
      id: 'cns-m10-1',
      title: 'Public-Key Cryptosystems',
      summary: 'The five ingredients, encrypting with the receiver’s public key vs the sender’s private key, symmetric vs asymmetric, and the requirements a public-key system must meet.',
      minutes: 30,
      brief: [
        'Ingredients: plaintext, encryption algorithm, public and private key, ciphertext, decryption algorithm',
        'Confidentiality: encrypt with receiver’s PUBLIC key, decrypt with receiver’s PRIVATE key',
        'Authentication / signature: encrypt with sender’s PRIVATE key, verify with sender’s PUBLIC key',
        'Uses: encryption, digital signatures, key exchange — based on one-way trapdoor functions',
      ],
      diagram: {
        title: 'Two ways to use a key pair',
        mermaid: `flowchart LR
  subgraph CONF["Confidentiality"]
    X1["X"] --> E1["Encrypt with Alice's PUBLIC key PUa"] --> Y1["Y"] --> D1["Decrypt with Alice's PRIVATE key PRa"] --> X2["X"]
  end
  subgraph AUTH["Authentication"]
    X3["X"] --> E2["Encrypt with Bob's PRIVATE key PRb"] --> Y2["Y"] --> D2["Decrypt with Bob's PUBLIC key PUb"] --> X4["X"]
  end`,
        hook: '"Lock for the receiver, sign as the sender." Secrecy uses the receiver’s keys; signatures use the sender’s keys.',
      },
      points: `### Five ingredients (slide 29)
1. **Plaintext** · 2. **Encryption algorithm** · 3. **Public and private key** · 4. **Ciphertext** · 5. **Decryption algorithm**.

### Two uses (slides 30–31)
1. **Encryption with public key**: Bob sends Y = E(PUa, X); only Alice (PRa) can read it → **confidentiality**.
2. **Encryption with private key**: Bob sends Y = E(PRb, X); anyone with PUb can verify → **authentication / signature**, no secrecy.

### Requirements of a public-key system
1. Easy to generate a key pair.
2. Easy to encrypt with PU and decrypt with PR.
3. **Infeasible to derive PR from PU**.
4. Infeasible to recover X from Y and PU.
5. (Useful) either key can be used first (RSA).
- Built on a **trapdoor one-way function**: easy one way, hard to reverse unless you know the trapdoor (for RSA: the factors p, q).

### Session keys (PYQ "role of session key")
Public-key operations are slow, so in practice public key **encrypts a random symmetric session key**, and the session key encrypts the data (PGP, TLS).`,
      extras: [
        table('Symmetric vs asymmetric cryptography', ['Point', 'Symmetric', 'Asymmetric (public key)'], [
          ['Keys', 'One shared secret key', 'Pair: public + private'],
          ['Speed', 'Fast', 'Slow (100–1000×)'],
          ['Key distribution', 'Hard — needs a secure channel or KDC', 'Public key can be published'],
          ['Services', 'Confidentiality (+ MAC)', 'Confidentiality, signature, key exchange'],
          ['Examples', 'DES, AES, RC4', 'RSA, ElGamal, DH, ECC'],
          ['Keys for n users', 'n(n−1)/2', '2n'],
        ]),
      ],
      pyq: [
        { topic: 'Symmetric vs asymmetric / cipher model', asked: [
          ['2024', 'Differentiate symmetric cryptography from asymmetric key cryptography.'],
          ['2024', 'Explain in detail about public key cryptography and its components with a suitable block diagram.'],
          ['2021', 'Describe public key cryptography. What is the role of the session key in public key schemes?'],
          ['2023', 'Explain asymmetric key cryptography in a short note.'],
          ['2025', 'Explain the components of an encryption algorithm: plaintext, encryption algorithm, secret key, ciphertext, decryption algorithm.'],
        ] },
      ],
      exam: {
        two: ['List the ingredients of a public-key cryptosystem.', 'Plaintext, encryption algorithm, public and private keys, ciphertext and decryption algorithm.'],
        five: [
          'Differentiate symmetric and asymmetric cryptography.',
          '• Use the 6-row table\n• One diagram each\n• Conclude: hybrid use — public key for the session key, symmetric for data',
        ],
        ten: [
          'Explain public-key cryptography with diagrams for confidentiality and authentication.',
          '1. Ingredients\n2. Diagram: encryption with PUa (confidentiality)\n3. Diagram: encryption with PRb (authentication)\n4. Combined E(PUb, E(PRa, X))\n5. Requirements and trapdoor idea\n6. Applications table (RSA: all three; DH: key exchange only; DSS: signature only)\n\nExaminer gives marks for: both diagrams with correct keys, requirements, applications.',
        ],
      },
      traps: [
        { mistake: 'Encrypting for secrecy with the sender’s private key', fix: 'Secrecy: receiver’s public key. Signature: sender’s private key.' },
        { mistake: 'Saying public key replaces symmetric crypto', fix: 'It is too slow for bulk data; it carries session keys.' },
      ],
      card: [
        'Ingredients: P, E, PU/PR, C, D',
        'Confidentiality: E(PU_receiver) · Signature: E(PR_sender)',
        'Requirement: PR not derivable from PU (trapdoor one-way)',
        'Hybrid: public key moves the session key; symmetric encrypts data',
      ],
      quiz: [
        ['To send Alice a secret, Bob encrypts with:', ['Bob’s private key', 'Alice’s public key', 'Alice’s private key', 'Bob’s public key'], 1, 'Only Alice’s private key decrypts.'],
        ['E(PRb, X) provides:', ['Confidentiality', 'Authentication', 'Both', 'Neither'], 1, 'Anyone verifies with PUb.'],
        ['Number of keys for 10 users with symmetric crypto (pairwise):', ['20', '45', '100', '10'], 1, 'n(n−1)/2.'],
        ['Which is NOT an ingredient listed on the slide?', ['Plaintext', 'Ciphertext', 'Firewall', 'Decryption algorithm'], 2, 'Five ingredients.'],
        ['Public-key security rests on:', ['Speed', 'Trapdoor one-way functions', 'Secret algorithms', 'Long passwords'], 1, 'Easy forward, hard backward.'],
      ],
    },
    {
      id: 'cns-m10-2',
      title: 'The RSA Algorithm',
      summary: 'Key generation, encryption and decryption — with the most-asked PYQ numerical (p = 3, q = 11, e = 7, M = 5) solved completely.',
      minutes: 40,
      brief: [
        'Choose primes p ≠ q; n = pq; φ(n) = (p−1)(q−1)',
        'Choose e with gcd(e, φ(n)) = 1, 1 < e < φ(n); d = e⁻¹ mod φ(n)',
        'PU = {e, n}, PR = {d, n}; C = Mᵉ mod n, M = Cᵈ mod n (M < n)',
        'Security: factoring n is hard; typical n = 1024 bits (≈ 309 digits), today 2048+',
      ],
      diagram: {
        title: 'RSA key generation, encryption, decryption',
        mermaid: `flowchart TB
  K1["Select primes p, q"] --> K2["n = p × q"]
  K2 --> K3["φ(n) = (p−1)(q−1)"]
  K3 --> K4["Pick e: gcd(e, φ(n)) = 1"]
  K4 --> K5["d = e⁻¹ mod φ(n)<br/>(extended Euclid)"]
  K5 --> PU["Public key {e, n}"]
  K5 --> PR["Private key {d, n}"]
  PU --> ENC["C = M^e mod n"]
  ENC --> DEC["M = C^d mod n"]
  PR --> DEC`,
        hook: '"p q n φ e d" — six letters in order. Then "C = M to the e, M = C to the d, both mod n".',
      },
      points: `### Algorithm (slide 33)
**Key generation (by Alice)**
1. Select primes **p, q**, p ≠ q.
2. **n = p × q**.
3. **φ(n) = (p − 1)(q − 1)**.
4. Select **e** with **gcd(φ(n), e) = 1**, 1 < e < φ(n).
5. **d ≡ e⁻¹ (mod φ(n))**, i.e. e·d mod φ(n) = 1.
6. **PU = {e, n}**, **PR = {d, n}**.

**Encryption (Bob, with Alice's public key)**: plaintext M < n → **C = Mᵉ mod n**.
**Decryption (Alice)**: **M = Cᵈ mod n**.

### Why it works
e·d = 1 + kφ(n) ⇒ Cᵈ = M^(ed) = M·(M^φ(n))ᵏ ≡ M (mod n) by Euler's theorem.

### RSA as a trapdoor one-way function (PYQ)
- f(M) = Mᵉ mod n is easy; inverting it without d is as hard as **factoring n**.
- The **trapdoor** is d (equivalently p and q).

### Slide example
p = 5, q = 7 → n = 35, φ = 24, e = d = 5 (25 mod 24 = 1). M = 2 → C = 2⁵ mod 35 = **32** → 32⁵ = 33554432 mod 35 = **2** ✔.`,
      extras: [
        table('Every RSA numerical seen in past papers — answers (verified)', ['p, q, e, M', 'n', 'φ(n)', 'd', 'C'], [
          ['3, 11, 7, 5', '33', '20', '3', '14'],
          ['17, 11, 7, 88', '187', '160', '23', '11'],
          ['7, 11, 13, 5', '77', '60', '37', '26'],
          ['11, 13, 11, 7', '143', '120', '11', '106'],
          ['7, 11, 17, 8', '77', '60', '53', '57'],
          ['17, 11, 7, 77 (d = 23 given)', '187', '160', '23', '121'],
          ['13, 17, 7', '221', '192', '55', '—'],
          ['23, 17, 3', '391', '352', '235', '—'],
          ['11, 3, 3', '33', '20', '7', '—'],
        ]),
      ],
      worked: {
        title: 'PYQ (asked in 4+ papers): p = 3, q = 11, e = 7, M = 5',
        problem: 'Find the keys, encrypt M and decrypt back.',
        steps: [
          { title: 'n and φ', desc: 'n = 3 × 11 = 33; φ(n) = 2 × 10 = 20' },
          { title: 'Check e', desc: 'gcd(7, 20) = 1 ✔' },
          { title: 'Find d', desc: '7·d ≡ 1 (mod 20): 7 × 3 = 21 ≡ 1 → d = 3' },
          { title: 'Keys', desc: 'PU = {7, 33}, PR = {3, 33}' },
          { title: 'Encrypt', desc: '5² = 25; 5⁴ = 625 mod 33 = 31; 5⁷ = 5⁴·5²·5 = 31·25·5 = 3875 mod 33 = 14 → C = 14' },
          { title: 'Decrypt', desc: '14³ = 2744 = 83 × 33 + 5 → M = 5 ✔' },
        ],
        solution: 'PU = {7, 33}, PR = {3, 33}, C = 14, decrypts to 5.',
      },
      pyq: [
        { topic: 'RSA: algorithm + numerical', asked: [
          ['2025', 'Perform encryption and decryption using RSA with p = 3, q = 11, e = 7, M = 5.'],
          ['2025', 'Write RSA algorithm. Encrypt and decrypt for p = 7, q = 11, e = 13, M = 5.'],
          ['2023', 'Estimate encryption and decryption for P = 7, Q = 11, E = 17, M = 8.'],
          ['2022', 'Define a one-way function, and perform RSA for p = 11, q = 13, e = 11, M = 7.'],
          ['2020', 'State RSA encryption and decryption as a trap-door one-way function. Explain RSA key generation.'],
        ] },
      ],
      exam: {
        two: ['Find d for RSA with p = 3, q = 11, e = 7.', 'n = 33, φ = 20, d = 7⁻¹ mod 20 = 3 (since 7 × 3 = 21 ≡ 1).'],
        five: [
          'Explain RSA key generation, encryption and decryption.',
          '• Six key-generation steps\n• C = Mᵉ mod n, M = Cᵈ mod n\n• Condition M < n\n• Small example (5, 7 → 32 → 2)\n• Security from factoring',
        ],
        ten: [
          'Explain the RSA algorithm and perform it for p = 17, q = 11, e = 7, M = 88.',
          '1. Algorithm with diagram\n2. n = 187, φ = 160, d = 23 (show extended Euclid)\n3. C = 88⁷ mod 187 = 11 using square-and-multiply\n4. M = 11²³ mod 187 = 88\n5. Correctness (Euler) and security (factoring, key size)\n\nExaminer gives marks for: all keys, the exponentiation steps, decryption check, security note.',
        ],
      },
      traps: [
        { mistake: 'Computing d mod n instead of mod φ(n)', fix: 'd = e⁻¹ mod φ(n).' },
        { mistake: 'Choosing e that shares a factor with φ(n)', fix: 'Check gcd(e, φ(n)) = 1 first (e.g. e = 3 fails for p = 7 since φ is divisible by 3).' },
        { mistake: 'Encrypting M ≥ n', fix: 'Split into blocks smaller than n.' },
      ],
      card: [
        'n = pq, φ = (p−1)(q−1), gcd(e, φ) = 1, d = e⁻¹ mod φ',
        'C = Mᵉ mod n; M = Cᵈ mod n',
        '3,11,7,5 → n 33, d 3, C 14 · 17,11,7,88 → n 187, d 23, C 11',
        'Trapdoor = d (or p, q); security = factoring',
      ],
      quiz: [
        ['p = 7, q = 11 → φ(n) =', ['77', '60', '70', '66'], 1, '6 × 10.'],
        ['p = 3, q = 11, e = 7 → d =', ['3', '7', '13', '17'], 0, '21 ≡ 1 mod 20.'],
        ['RSA encryption is:', ['C = Mᵈ mod n', 'C = Mᵉ mod n', 'C = M·e mod n', 'C = eᴹ mod n'], 1, 'With the public exponent.'],
        ['The RSA public key is:', ['{d, n}', '{e, n}', '{p, q}', '{e, d}'], 1, 'PU = {e, n}.'],
        ['RSA security depends on the difficulty of:', ['Discrete log', 'Factoring n', 'Hash collisions', 'Brute force on e'], 1, 'Knowing p, q gives d.'],
      ],
    },
    {
      id: 'cns-m10-3',
      title: 'RSA Numericals: Fast Exponentiation and "Find M" Problems',
      summary: 'Square-and-multiply for big powers, plus the PYQ types "intercept C, find M" and "given e and n, find d".',
      minutes: 35,
      brief: [
        'Square-and-multiply: write the exponent in binary, square at every bit, multiply when the bit is 1',
        'Reduce mod n after EVERY multiplication — numbers stay small',
        '"Intercepted C" questions: factor small n → φ → d → M = Cᵈ mod n',
        'Check primes before using them (e.g. e = 3 needs φ(n) not divisible by 3)',
      ],
      diagram: {
        title: 'Square-and-multiply for 88⁷ mod 187',
        mermaid: `flowchart LR
  A["7 = 111 in binary"] --> B["88¹ = 88"]
  B --> C["88² = 7744 → 77"]
  C --> D["88⁴ = 77² = 5929 → 132"]
  D --> E["88⁷ = 88⁴ × 88² × 88<br/>= 132 × 77 × 88"]
  E --> F["132×77 = 10164 → 66<br/>66 × 88 = 5808 → 11"]`,
        hook: '"Square, reduce, multiply, reduce." Never compute the whole power — reduce after every step.',
      },
      points: `### Square-and-multiply
1. Write the exponent in binary (7 = 111, 23 = 10111).
2. Compute M¹, M², M⁴, M⁸ … by repeated squaring, **mod n each time**.
3. Multiply the powers whose bits are 1, **mod n after each multiplication**.

### "Find the plaintext" type (PYQ)
1. Factor n (small in exam questions).
2. φ(n) = (p − 1)(q − 1).
3. d = e⁻¹ mod φ(n).
4. M = Cᵈ mod n.

### Checking a key choice (PYQ)
- p = 173, q = 149, e = 3: φ = 172 × 148 = 25456; gcd(3, 25456) = 1 → **valid**.
- Mapping A = 1 … Z = 26 with p = 3, q = 7 (n = 21): **problems** — letters ≥ 21 (U … Z) cannot be encrypted (M must be < n), and a tiny n is factored instantly; single letters also give a simple substitution table.`,
      extras: [
        table('"Find M / find d" PYQs — verified answers', ['Given', 'Factor', 'φ(n)', 'd', 'Answer'], [
          ['C = 8, e = 13, n = 33', '3 × 11', '20', '17', 'M = 2'],
          ['C = 20, e = 13, n = 77', '7 × 11', '60', '37', 'M = 48'],
          ['e = 65, n = 2881', '43 × 67', '2772', '725', 'PR = {725, 2881}'],
          ['p = 11, q = 19, d = 17, C = 80', 'n = 209', '180', '17 (given; e = 53)', 'M = 80¹⁷ mod 209 = 119'],
        ]),
      ],
      worked: {
        title: 'Intercepted C = 8, e = 13, n = 33. Find M.',
        problem: 'You only know the public key and the ciphertext.',
        steps: [
          { title: 'Factor', desc: '33 = 3 × 11' },
          { title: 'φ', desc: '2 × 10 = 20' },
          { title: 'd', desc: '13·d ≡ 1 (mod 20): 13 × 17 = 221 = 11 × 20 + 1 → d = 17' },
          { title: 'Powers of 8', desc: '8² = 64 → 31; 8⁴ = 31² = 961 → 4; 8⁸ = 16; 8¹⁶ = 256 → 25' },
          { title: 'Combine (17 = 16 + 1)', desc: '8¹⁷ = 8¹⁶ × 8 = 25 × 8 = 200 → 200 − 198 = 2' },
        ],
        solution: 'M = 2. Check: 2¹³ = 8192 = 248 × 33 + 8 ✔.',
      },
      pyq: [
        { topic: 'RSA: algorithm + numerical', asked: [
          ['2022', 'In a public key system using RSA, you intercept C = 8 sent to a user whose public key is e = 13, n = 33. What is M?'],
          ['2021', 'You intercept C = 20 with e = 13, n = 77. What is M? The public key of a user is e = 65, n = 2881 — find the private key.'],
          ['2021', 'Alice chooses 173 and 149 as primes and 3 as public key. Check whether they are valid.'],
          ['2020', 'For p = 11, q = 19 and d = 17, apply RSA to the cipher message 80 and find the plaintext.'],
          ['2021', 'Alice and Bob use RSA with p = 13, q = 17, e = 7: find d and encrypt "CRYPTOGRAPHY" using 00–25.'],
        ] },
      ],
      exam: {
        two: ['Compute 5⁷ mod 33 quickly.', '5² = 25, 5⁴ = 625 mod 33 = 31, 5⁷ = 31 × 25 × 5 = 3875 mod 33 = 14.'],
        five: [
          'Intercept C = 20, e = 13, n = 77; find M.',
          '• 77 = 7 × 11, φ = 60\n• d = 13⁻¹ mod 60 = 37 (13 × 37 = 481 = 8 × 60 + 1)\n• M = 20³⁷ mod 77 by square-and-multiply = 48\n• Check 48¹³ mod 77 = 20',
        ],
        ten: [
          'Explain fast modular exponentiation and use RSA for p = 17, q = 11, e = 7, M = 88.',
          '1. Why fast exponentiation is needed\n2. Algorithm (binary method) with pseudo-steps\n3. Keys n = 187, φ = 160, d = 23\n4. 88⁷ mod 187 = 11 step by step\n5. 11²³ mod 187 = 88 (23 = 10111: 11, 11², 11⁴, 11¹⁶)\n\nExaminer gives marks for: method, every intermediate value, final check.',
        ],
      },
      traps: [
        { mistake: 'Forgetting to reduce mod n after a multiplication', fix: 'Reduce after every square and every multiply.' },
        { mistake: 'Using n instead of φ(n) to find d', fix: 'd is the inverse modulo φ(n).' },
        { mistake: 'Encrypting letters with values ≥ n', fix: 'M must be smaller than n.' },
      ],
      card: [
        'Square-and-multiply; reduce mod n every step',
        '88⁷ mod 187 = 11 (88²→77, 88⁴→132)',
        'C=8,e=13,n=33 → d 17, M 2 · C=20,e=13,n=77 → d 37, M 48',
        'e=65, n=2881 = 43×67 → d = 725',
      ],
      quiz: [
        ['88² mod 187 =', ['77', '88', '132', '11'], 0, '7744 − 41 × 187 = 77.'],
        ['13⁻¹ mod 20 =', ['17', '13', '7', '3'], 0, '13 × 17 = 221 ≡ 1.'],
        ['For n = 33, e = 13, C = 8, M =', ['2', '8', '5', '14'], 0, 'Worked example.'],
        ['2881 factors as:', ['43 × 67', '41 × 71', '37 × 79', '47 × 61'], 0, '43 × 67 = 2881.'],
        ['In square-and-multiply you multiply when the exponent bit is:', ['0', '1', 'Always', 'Never'], 1, 'Binary method.'],
      ],
    },
    {
      id: 'cns-m10-4',
      title: 'Attacks on RSA',
      summary: 'Factorisation, chosen-ciphertext, low encryption exponent (broadcast + CRT), revealed decryption exponent, plaintext attacks, common modulus and implementation (timing, power) attacks — with countermeasures.',
      minutes: 35,
      brief: [
        'Factorise n → φ(n) → d: the basic attack; defence = large n (2048+ bits)',
        'Chosen ciphertext: Y = C·Xᵉ, get Z = Yᵈ = P·X, then P = Z·X⁻¹ mod n',
        'Broadcast (e = 3 to 3 receivers): CRT gives P³ exactly → cube root',
        'Leaked d lets Eve factor n → new n needed; common modulus lets any member factor n',
      ],
      diagram: {
        title: 'Taxonomy of attacks on RSA (Fig. 10.8)',
        mermaid: `flowchart LR
  R["Attacks on RSA"] --> F["Factorization"]
  R --> CC["Chosen-ciphertext"]
  R --> EE["Encryption exponent<br/>Coppersmith, broadcast,<br/>related messages, short pad"]
  R --> DE["Decryption exponent<br/>revealed, low exponent"]
  R --> PL["Plaintext<br/>short message, cyclic, unconcealed"]
  R --> MO["Modulus<br/>common modulus"]
  R --> IM["Implementation<br/>timing, power"]`,
        hook: '"F-C-E-D-P-M-I": Factor, Chosen-ciphertext, Encryption exponent, Decryption exponent, Plaintext, Modulus, Implementation.',
      },
      points: `### 1. Factorisation (slide 36)
Factor n → p, q → φ(n) → d. Defence: n ≥ 2048 bits, p and q large and not close together.

### 2. Chosen-ciphertext attack (slide 36)
1. Eve picks random X ∈ Zₙ*.
2. **Y = C·Xᵉ mod n**.
3. Gets Bob to decrypt Y: **Z = Yᵈ = Cᵈ·X^(ed) = P·X mod n**.
4. **P = Z·X⁻¹ mod n**.
Defence: padding (OAEP), never decrypt arbitrary text blindly.

### 3. Encryption exponent — broadcast attack (slide 37)
Same P sent with e = 3 to moduli n₁, n₂, n₃: C₁ = P³ mod n₁ … CRT gives **P³ mod n₁n₂n₃ = P³ exactly** (P³ < n₁n₂n₃) → integer cube root gives P. Defence: random padding per message; e = 65537.

### 4. Decryption exponent (slide 38)
- **Revealed d**: Eve can decrypt and, with a probabilistic algorithm, **factor n**. So Bob must create a **new n, new e and new d** — just changing e and d is NOT safe (PYQ).
- **Low d** (d < n^0.25/3): Wiener's attack recovers d.

### 5. Plaintext attacks
Short message (encrypt all small possibilities), cyclic attack (repeated encryption returns to P), unconcealed messages (Mᵉ = M, e.g. M = 0, 1).

### 6. Common modulus (slide 39)
A trusted party gives everyone the same n with different (e, d). Any member can use **their own e, d** to factor n and then compute anyone's private key. Defence: unique n per user.

### 7. Implementation
**Timing** (decryption time leaks bits of d) and **power** analysis. Defence: constant-time exponentiation, blinding.`,
      pyq: [
        { topic: 'RSA: attacks / security', asked: [
          ['2025', 'Identify the possible threats for the RSA algorithm and list their countermeasures.'],
          ['2024', 'Explain the implementation of RSA and its attacks in detail.'],
          ['2018', 'Bob leaks his private key. Instead of a new modulus he generates a new public and private key. Is this safe?'],
          ['2019', 'An adversary changes one bit of e in Bob’s public key email; Alice encrypts m twice. How can the adversary recover m?'],
          ['2021', 'If a plaintext block shares a common factor with n, does it help recover the plaintext without the private key?'],
        ] },
      ],
      exam: {
        two: ['Why is a common modulus dangerous in RSA?', 'Any user who knows their own (e, d) for the shared n can factor n, and then compute every other user’s private key from their public exponent.'],
        five: [
          'Explain the chosen-ciphertext attack on RSA.',
          '• Setting: Eve has C = Pᵉ mod n\n• Steps: choose X, Y = C·Xᵉ, obtain Z = Yᵈ\n• Algebra Z = P·X → P = Z·X⁻¹\n• Defence: OAEP padding',
        ],
        ten: [
          'Explain the possible attacks on RSA with countermeasures.',
          '1. Taxonomy diagram\n2. Factorisation\n3. Chosen ciphertext with algebra\n4. Broadcast attack with CRT\n5. Revealed/low d\n6. Common modulus\n7. Timing/power\n8. Countermeasure table\n\nExaminer gives marks for: the diagram, the chosen-ciphertext algebra, broadcast with CRT, countermeasures.',
        ],
      },
      traps: [
        { mistake: 'Saying a leaked d is fixed by choosing new e and d', fix: 'Leaked d reveals the factors of n, so n itself must change.' },
        { mistake: 'Thinking small e is always safe', fix: 'e = 3 without padding is broken by the broadcast attack.' },
      ],
      card: [
        'F-C-E-D-P-M-I taxonomy',
        'Chosen ciphertext: Y = C·Xᵉ → Z = P·X → P = Z·X⁻¹',
        'Broadcast e = 3 + CRT → P³ → cube root',
        'Leaked d → factor n → new n required',
        'Common modulus → members factor n · timing/power → constant time',
      ],
      quiz: [
        ['In the chosen-ciphertext attack, Eve finally computes:', ['P = Z·X⁻¹ mod n', 'P = Z·X mod n', 'P = Yᵉ', 'P = C·X'], 0, 'Remove X.'],
        ['The broadcast attack works when the same message is sent with:', ['Large e to one user', 'Small e (e.g. 3) to several users without padding', 'Different messages', 'OAEP'], 1, 'CRT recovers P³.'],
        ['After d is leaked, Bob should:', ['Change only e', 'Change only d', 'Generate a new n, e and d', 'Do nothing'], 2, 'n can be factored.'],
        ['Timing attacks belong to which category?', ['Modulus', 'Implementation', 'Plaintext', 'Factorisation'], 1, 'Side channels.'],
        ['Which attack applies when many users share one n?', ['Cyclic', 'Common modulus', 'Short message', 'Timing'], 1, 'Slide 39.'],
      ],
    },
  ],
  [
    ['RSA with p = 7, q = 11, e = 13, M = 5 gives C =', ['26', '5', '37', '60'], 0, '5¹³ mod 77 = 26.', 'hard'],
    ['RSA with p = 17, q = 11, e = 7: d =', ['23', '7', '160', '187'], 0, '7 × 23 = 161 ≡ 1 mod 160.', 'medium'],
    ['In RSA, n is:', ['p + q', 'p × q', '(p−1)(q−1)', 'e × d'], 1, 'Modulus.', 'easy'],
    ['RSA decryption formula:', ['M = Cᵈ mod n', 'M = Cᵉ mod n', 'M = C·d', 'M = d mod n'], 0, 'Private exponent.', 'easy'],
    ['Which e is INVALID for p = 7, q = 13 (φ = 72)?', ['5', '7', '9', '11'], 2, 'gcd(9, 72) = 9.', 'medium'],
    ['C = 8, e = 13, n = 33. Plaintext M =', ['2', '8', '14', '17'], 0, 'd = 17.', 'hard'],
    ['Typical RSA modulus size given on the slide:', ['56 bits', '1024 bits (309 digits)', '128 bits', '64 digits'], 1, 'Today 2048+.', 'easy'],
    ['To provide confidentiality, the sender encrypts with:', ['Own private key', 'Receiver’s public key', 'Receiver’s private key', 'Own public key'], 1, 'Slide 30.', 'easy'],
    ['RSA correctness follows from:', ['Fermat only', 'Euler’s theorem', 'CRT only', 'Birthday paradox'], 1, 'M^(1+kφ) ≡ M.', 'medium'],
    ['The trapdoor in RSA is:', ['e', 'n', 'd (or p and q)', 'M'], 2, 'Inverts the one-way function.', 'medium'],
    ['Chosen-ciphertext attack first computes:', ['Y = C·Xᵉ mod n', 'Y = C + X', 'Y = Cᵈ', 'Y = Xᵈ'], 0, 'Blinding.', 'hard'],
    ['The broadcast attack uses which theorem?', ['Fermat', 'CRT', 'Euler', 'Lagrange'], 1, 'Combine three congruences.', 'medium'],
    ['A defence against chosen-ciphertext and broadcast attacks is:', ['Smaller n', 'Randomised padding such as OAEP', 'ECB mode', 'Sharing n'], 1, 'Padding.', 'medium'],
    ['Symmetric keys needed for 100 users (pairwise) are:', ['200', '4950', '100', '10000'], 1, '100 × 99 / 2.', 'medium'],
    ['88⁷ mod 187 =', ['11', '77', '132', '88'], 0, 'Worked example.', 'hard'],
    ['e = 65, n = 2881: the private exponent d =', ['725', '65', '2772', '43'], 0, 'φ = 42 × 66 = 2772.', 'hard'],
    ['Power analysis is a:', ['Mathematical attack', 'Side-channel implementation attack', 'Protocol', 'Hash'], 1, 'Implementation.', 'easy'],
    ['Public-key encryption is mainly used in practice to:', ['Encrypt large files directly', 'Exchange or protect symmetric session keys and sign', 'Replace hashes', 'Compress data'], 1, 'Hybrid systems.', 'easy'],
  ]
);
