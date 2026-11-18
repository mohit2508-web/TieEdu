// Module 3 — Number Theory & Algebraic Structures (Term 1, used everywhere after)
// Every number below was computed by script before it was written here.
import { cnsModule } from './helpers';
import { table } from '../nineBlocks';

export const module3 = cnsModule(
  3,
  'Number Theory & Algebraic Structures',
  'Modular arithmetic, Euclid and extended Euclid, Fermat, Euler, primitive roots, CRT, Miller–Rabin, and groups, rings and fields up to GF(2ⁿ) — the maths behind RSA, Diffie–Hellman and AES, with every PYQ numerical solved.',
  [
    {
      id: 'cns-m3-1',
      title: 'Modular Arithmetic, Euclid and the Extended Euclidean Algorithm',
      summary: 'Find gcd by repeated division and the multiplicative inverse with the extended Euclid table — needed for RSA, Hill and affine ciphers.',
      minutes: 35,
      brief: [
        'a mod n = remainder in 0 … n−1 (negative numbers: add n until positive)',
        'Euclid: gcd(a, b) = gcd(b, a mod b), stop when remainder is 0',
        'Inverse a⁻¹ mod n exists only when gcd(a, n) = 1',
        'Extended Euclid finds the inverse with a q / r / t table',
      ],
      diagram: {
        title: 'Euclid’s algorithm loop',
        mermaid: `flowchart TB
  S["Start with a, b (a > b)"] --> D["Divide: a = q·b + r"]
  D --> C{"r = 0 ?"}
  C -->|no| N["a ← b, b ← r"]
  N --> D
  C -->|yes| G["gcd = b"]`,
        hook: '"Divide, drop, repeat": divide the bigger by the smaller, drop the bigger, keep the remainder, repeat. The last non-zero remainder is the gcd.',
      },
      points: `### Modular arithmetic rules
1. **a ≡ b (mod n)** if n divides (a − b).
2. Negative: −18 mod 14 → −18 + 28 = **10**. −16 mod 13 → **10**.
3. (a + b) mod n = [(a mod n) + (b mod n)] mod n — same for × — so reduce early.
4. **Zₙ** = {0, 1, …, n−1}; **Zₙ\\*** = members of Zₙ coprime to n (e.g. Z₁₀\\* = {1, 3, 7, 9}).

### Euclid's algorithm (gcd)
1. Write a = q·b + r.
2. Replace (a, b) by (b, r).
3. Stop when r = 0; the gcd is the last non-zero remainder.

### Extended Euclid (inverse of b mod n)
Table columns **q, r1, r2, r, t1, t2, t** with r1 = n, r2 = b, t1 = 0, t2 = 1:
1. q = r1 div r2, r = r1 − q·r2, **t = t1 − q·t2**.
2. Shift: r1 ← r2, r2 ← r, t1 ← t2, t2 ← t.
3. Stop when r2 = 0. If r1 = 1, the inverse is **t1** (add n if negative).`,
      extras: [
        table('Extended Euclid: inverse of 550 mod 1759 (the standard textbook table)', ['q', 'r1', 'r2', 'r', 't1', 't2', 't'], [
          ['3', '1759', '550', '109', '0', '1', '−3'],
          ['5', '550', '109', '5', '1', '−3', '16'],
          ['21', '109', '5', '4', '−3', '16', '−339'],
          ['1', '5', '4', '1', '16', '−339', '355'],
          ['4', '4', '1', '0', '−339', '355', '−1759'],
          ['', '1', '0', '', '355', '', 'r1 = 1 → inverse = 355'],
        ]),
      ],
      worked: {
        title: 'Find gcd(1970, 1066) — asked in several papers',
        problem: 'Use Euclid’s algorithm.',
        steps: [
          { title: 'Divisions', desc: '1970 = 1×1066 + 904 · 1066 = 1×904 + 162 · 904 = 5×162 + 94 · 162 = 1×94 + 68 · 94 = 1×68 + 26' },
          { title: 'Continue', desc: '68 = 2×26 + 16 · 26 = 1×16 + 10 · 16 = 1×10 + 6 · 10 = 1×6 + 4 · 6 = 1×4 + 2 · 4 = 2×2 + 0' },
          { title: 'Answer', desc: 'Last non-zero remainder = 2' },
        ],
        solution: 'gcd(1970, 1066) = 2. Other PYQ answers: gcd(24140, 16762) = 34 · gcd(2740, 1760) = 20 · gcd(24120, 1640) = 40 · gcd(300, 42) = 6 · 1234⁻¹ mod 4321 = 3239 · 7⁻¹ mod 26 = 15.',
      },
      pyq: [
        { topic: 'Euclid / extended Euclid / modular inverse', asked: [
          ['2025', 'Use the extended Euclidean algorithm to find the multiplicative inverse of 1234 mod 4321.'],
          ['2023', 'Find gcd(1970, 1066) using Euclid’s algorithm.'],
          ['2022', 'Explain Euclidean algorithm. Using it, determine gcd(24140, 16762).'],
          ['2022', 'Apply the extended Euclidean algorithm on GCD(171, 13).'],
          ['2019', 'Find (i) 70⁻¹ mod 101 (ii) 16⁻¹ mod 323.'],
        ] },
        { topic: 'Modular arithmetic / exponentiation', asked: [
          ['2025', 'Find −18 mod 14.'],
          ['2021', 'Find the residues of 6 when n = 8.'],
          ['2020', 'Result of −16 mod 13 = ____.'],
        ] },
      ],
      exam: {
        two: ['When does a multiplicative inverse mod n exist?', 'a⁻¹ mod n exists if and only if gcd(a, n) = 1. Example: 7⁻¹ mod 26 = 15 because 7 × 15 = 105 ≡ 1 (mod 26); 13 has no inverse mod 26.'],
        five: [
          'Find 550⁻¹ mod 1759 using the extended Euclidean algorithm.',
          '• State the rule t = t1 − q·t2\n• Draw the full q/r1/r2/r/t1/t2/t table (5 rows)\n• Stop at r2 = 0, r1 = 1\n• Answer 355; verify 550 × 355 = 195250 = 111 × 1759 + 1',
        ],
        ten: [
          'Explain Euclid’s and the extended Euclidean algorithm with examples and their use in cryptography.',
          '1. Euclid: rule, flow diagram, gcd(1970, 1066) = 2 worked\n2. Extended Euclid: table method, inverse of 550 mod 1759 = 355\n3. Verification step\n4. Uses: RSA (d = e⁻¹ mod φ(n)), affine and Hill ciphers, CRT\n\nExaminer gives marks for: both tables complete, correct final answers, at least two uses named.',
        ],
      },
      traps: [
        { mistake: 'Stopping one row early and reporting the last t instead of t1', fix: 'Stop when r2 becomes 0; the answer sits in the t1 column of that final state.' },
        { mistake: 'Leaving a negative inverse such as −339', fix: 'Add the modulus until it is positive.' },
        { mistake: 'Writing −18 mod 14 = −4', fix: 'Remainders are always 0 … n−1: −18 + 28 = 10.' },
      ],
      card: [
        'a mod n ∈ {0 … n−1}; for negatives add n',
        'Euclid: gcd(a, b) = gcd(b, a mod b)',
        'Inverse exists iff gcd = 1; extended Euclid: t = t1 − q·t2',
        'gcd(1970,1066)=2 · 550⁻¹ mod 1759 = 355 · 1234⁻¹ mod 4321 = 3239',
      ],
      quiz: [
        ['−18 mod 14 =', ['−4', '4', '10', '14'], 2, '−18 + 28 = 10.'],
        ['gcd(2740, 1760) =', ['10', '20', '40', '60'], 1, 'Euclid ends with remainder 20.'],
        ['3⁻¹ mod 26 =', ['9', '7', '17', '13'], 0, '3 × 9 = 27 ≡ 1.'],
        ['Which has NO inverse mod 26?', ['5', '11', '13', '25'], 2, 'gcd(13, 26) = 13.'],
        ['Z₁₀* is:', ['{0,…,9}', '{1, 3, 7, 9}', '{1, 2, 5}', '{2, 4, 6, 8}'], 1, 'Numbers coprime to 10.'],
      ],
    },
    {
      id: 'cns-m3-2',
      title: 'Fermat, Euler and Primitive Roots',
      summary: 'Euler’s totient, Fermat’s and Euler’s theorems for fast modular powers, and primitive roots — the base of RSA and Diffie–Hellman.',
      minutes: 35,
      brief: [
        'φ(n) = count of numbers 1 … n coprime to n; φ(p) = p − 1; φ(pq) = (p−1)(q−1)',
        'Fermat: aᵖ⁻¹ ≡ 1 (mod p) for prime p, gcd(a, p) = 1',
        'Euler: a^φ(n) ≡ 1 (mod n) when gcd(a, n) = 1 — RSA works because of this',
        'g is a primitive root of p if its powers produce all of 1 … p−1; there are φ(p−1) of them',
      ],
      diagram: {
        title: 'Shortcut for aᵏ mod p',
        mermaid: `flowchart LR
  A["aᵏ mod p, p prime"] --> B["Reduce exponent:<br/>k mod (p−1)"]
  B --> C["Fermat: a^(p−1) ≡ 1"]
  C --> D["aᵏ ≡ a^(k mod (p−1)) mod p"]
  D --> E["Small power → answer"]`,
        hook: '"Exponents live mod p−1." For a prime modulus, cut the power down mod (p−1) before calculating anything.',
      },
      points: `### Euler totient φ(n)
1. **φ(p) = p − 1** for prime p.
2. **φ(p·q) = (p − 1)(q − 1)** for distinct primes (RSA!).
3. **φ(pᵉ) = pᵉ − pᵉ⁻¹**.
4. General: **φ(n) = n·∏(1 − 1/p)** over the prime factors p of n.
- φ(300): 300 = 2²·3·5² → 300 × ½ × ⅔ × ⅘ = **80**. φ(35) = 4 × 6 = **24**. φ(18) = **6**.

### Fermat's little theorem
1. **aᵖ⁻¹ ≡ 1 (mod p)** if p is prime and p ∤ a.
2. Alternative form: **aᵖ ≡ a (mod p)** for every a.
3. Use: 2¹⁰⁰ mod 7 → 100 mod 6 = 4 → 2⁴ = 16 → **2**. Check: 2³ = 8 ≡ 1, 2¹⁰⁰ = (2³)³³·2 ≡ 2 ✔.

### Euler's theorem
1. **a^φ(n) ≡ 1 (mod n)** if gcd(a, n) = 1. Fermat is the special case n = p.
2. RSA correctness: e·d ≡ 1 (mod φ(n)) ⇒ (Mᵉ)ᵈ = M^(1 + kφ(n)) ≡ M (mod n).

### Primitive roots
1. g is a **primitive root mod p** if g¹, g², …, gᵖ⁻¹ give every value 1 … p−1.
2. Test: g is a primitive root iff g^((p−1)/q) ≢ 1 for every prime q dividing p − 1.
3. Number of primitive roots = **φ(p − 1)**.`,
      extras: [
        table('Primitive roots asked in past papers (all verified)', ['p', 'φ(p−1)', 'Primitive roots'], [
          ['7', '2', '3, 5'],
          ['11', '4', '2, 6, 7, 8'],
          ['13', '4', '2, 6, 7, 11'],
          ['19', '6', '2, 3, 10, 13, 14, 15'],
          ['23', '10', '5, 7, 10, 11, 14, 15, 17, 19, 20, 21'],
        ]),
      ],
      worked: {
        title: 'Show that 2 is a primitive root of 11',
        problem: 'Compute successive powers of 2 mod 11.',
        steps: [
          { title: 'Powers', desc: '2¹=2, 2²=4, 2³=8, 2⁴=16≡5, 2⁵=10, 2⁶=20≡9, 2⁷=18≡7, 2⁸=14≡3, 2⁹=6, 2¹⁰=12≡1' },
          { title: 'Check', desc: 'The ten values {2,4,8,5,10,9,7,3,6,1} are exactly 1 … 10, each once.' },
          { title: 'Quick test (for the exam)', desc: 'p − 1 = 10 = 2 × 5. 2^(10/2) = 2⁵ = 10 ≠ 1 and 2^(10/5) = 2² = 4 ≠ 1 → primitive root.' },
        ],
        solution: '2 is a primitive root of 11. All of them: 2, 6, 7, 8 (φ(10) = 4 of them). Fermat PYQ: a⁹⁷⁹⁴ ≡ 4 (mod 73) → 9794 mod 72 = 2 → a² ≡ 4 → a = 2 or 71.',
      },
      pyq: [
        { topic: 'Fermat & Euler theorems, Euler totient', asked: [
          ['2024', 'State and prove Fermat’s theorem. Find a between 0 and 72 with a⁹⁷⁹⁴ ≡ 4 (mod 73).'],
          ['2022', 'Define Euler’s totient function. Prove that φ(pq) = (p−1)(q−1).'],
          ['2023', 'Define and discuss the Euler totient function. Why is it important in cryptography?'],
          ['2025', 'Find the value of φ(10).'],
          ['2017', 'State and prove Euler’s theorem. Compute φ(300).'],
        ] },
        { topic: 'Primitive roots', asked: [
          ['2024', 'Find all primitive roots of 13.'],
          ['2021', 'Find all the primitive roots of 11.'],
          ['2025', 'Show that 5 is a primitive root of 23.'],
        ] },
        { topic: 'Modular arithmetic / exponentiation', asked: [
          ['2023', 'Calculate 2¹⁰⁰ mod 7.'],
          ['2025', 'Find 6¹⁰ mod 11.'],
          ['2018', 'Calculate the last two digits of 17¹⁶.'],
        ] },
      ],
      exam: {
        two: ['State Fermat’s little theorem with an example.', 'If p is prime and gcd(a, p) = 1, then aᵖ⁻¹ ≡ 1 (mod p). Example: 6¹⁰ mod 11 = 1.'],
        five: [
          'Define Euler’s totient and prove φ(pq) = (p − 1)(q − 1).',
          '• Definition with φ(10) = 4 example\n• Count numbers < pq NOT coprime: multiples of p (q − 1 of them) and of q (p − 1 of them)\n• φ(pq) = (pq − 1) − (q − 1) − (p − 1) = (p − 1)(q − 1)\n• Use in RSA key generation',
        ],
        ten: [
          'State and prove Fermat’s and Euler’s theorems and show their role in RSA.',
          '1. Statements of both theorems\n2. Proof idea of Fermat (the set {a, 2a, …, (p−1)a} mod p is a rearrangement of {1, …, p−1}; multiply all)\n3. Euler as generalisation with Zₙ*\n4. Worked: 2¹⁰⁰ mod 7 = 2, φ(300) = 80\n5. RSA correctness from Euler\n\nExaminer gives marks for: both statements with conditions, a proof sketch, one numerical, the RSA link.',
        ],
      },
      traps: [
        { mistake: 'Reducing the exponent mod p instead of mod (p − 1)', fix: 'Fermat makes exponents cycle every p − 1.' },
        { mistake: 'Writing φ(p) = p', fix: 'Every number 1 … p−1 is coprime to a prime p, and p itself is not, so φ(p) = p − 1.' },
        { mistake: 'Listing 3 as a primitive root of 11', fix: '3⁵ = 243 ≡ 1 (mod 11), so 3 only produces 5 values. Always run the q-test.' },
      ],
      card: [
        'φ(p) = p−1 · φ(pq) = (p−1)(q−1) · φ(300) = 80 · φ(35) = 24',
        'Fermat aᵖ⁻¹ ≡ 1 (mod p) · Euler a^φ(n) ≡ 1 (mod n)',
        'aᵏ mod p → reduce k mod (p−1) first; 2¹⁰⁰ mod 7 = 2',
        'Primitive root test: g^((p−1)/q) ≠ 1 for every prime q | p−1; count = φ(p−1)',
        'Roots: 11 → 2,6,7,8 · 13 → 2,6,7,11 · 23 → 5,7,…',
      ],
      quiz: [
        ['φ(35) =', ['34', '24', '12', '30'], 1, '(5−1)(7−1).'],
        ['2¹⁰⁰ mod 7 =', ['1', '2', '4', '6'], 1, '100 mod 6 = 4 is the Fermat route; 2⁴ = 16 ≡ 2.'],
        ['How many primitive roots does 13 have?', ['4', '6', '12', '2'], 0, 'φ(12) = 4.'],
        ['Fermat’s theorem says, for prime p and gcd(a,p)=1:', ['aᵖ ≡ 1', 'aᵖ⁻¹ ≡ 1 (mod p)', 'a^φ(p) ≡ 0', 'a² ≡ 1'], 1, 'Standard statement.'],
        ['Which is a primitive root of 11?', ['3', '4', '2', '5'], 2, '2 generates all 10 non-zero residues.'],
      ],
    },
    {
      id: 'cns-m3-3',
      title: 'Chinese Remainder Theorem and Primality Testing',
      summary: 'Solve a system of congruences with CRT in four columns, and test primes with Fermat and Miller–Rabin.',
      minutes: 35,
      brief: [
        'CRT: x ≡ aᵢ (mod mᵢ) with pairwise coprime mᵢ has one solution mod M = ∏mᵢ',
        'x = Σ aᵢ·Mᵢ·yᵢ mod M, where Mᵢ = M/mᵢ and yᵢ = Mᵢ⁻¹ mod mᵢ',
        'Miller–Rabin: write n − 1 = 2ᵏ·q, test a^q, then square up to k − 1 times',
        'Result is "composite" (certain) or "probably prime"',
      ],
      diagram: {
        title: 'CRT in four columns',
        mermaid: `flowchart LR
  A["1. M = m₁·m₂·m₃"] --> B["2. Mᵢ = M / mᵢ"]
  B --> C["3. yᵢ = Mᵢ⁻¹ mod mᵢ"]
  C --> D["4. x = Σ aᵢ·Mᵢ·yᵢ mod M"]`,
        hook: '"M, Mᵢ, inverse, add." Make a table with columns a, m, M/m, inverse — then one sum gives x.',
      },
      points: `### Chinese Remainder Theorem
1. Moduli must be **pairwise coprime**.
2. **M = m₁ × m₂ × … × mₖ**.
3. **Mᵢ = M / mᵢ**; **yᵢ = Mᵢ⁻¹ mod mᵢ** (small, so trial or extended Euclid).
4. **x = (a₁M₁y₁ + a₂M₂y₂ + …) mod M**.
5. Use in cryptography: fast RSA decryption (work mod p and mod q), the broadcast attack on RSA with e = 3.

### Fermat primality test
- Pick a; if aⁿ⁻¹ ≢ 1 (mod n) → **composite**. If ≡ 1 → probably prime (Carmichael numbers like 561 fool it).

### Miller–Rabin test
1. Write **n − 1 = 2ᵏ·q** with q odd.
2. Pick a (1 < a < n − 1). Compute **x = a^q mod n**.
3. If x = 1 or x = n − 1 → **probably prime**.
4. Repeat k − 1 times: x = x² mod n; if x = n − 1 → **probably prime**.
5. Otherwise → **composite**.
6. Error after t random bases ≤ (1/4)ᵗ.`,
      extras: [
        table('CRT worked table: x ≡ 2 (mod 3), x ≡ 3 (mod 5), x ≡ 2 (mod 7)', ['aᵢ', 'mᵢ', 'Mᵢ = 105/mᵢ', 'yᵢ = Mᵢ⁻¹ mod mᵢ', 'aᵢ·Mᵢ·yᵢ'], [
          ['2', '3', '35', '2 (35 ≡ 2, 2·2 = 4 ≡ 1)', '140'],
          ['3', '5', '21', '1 (21 ≡ 1)', '63'],
          ['2', '7', '15', '1 (15 ≡ 1)', '30'],
          ['', '', '', 'Sum = 233', 'x = 233 mod 105 = 23'],
        ]),
      ],
      worked: {
        title: 'Miller–Rabin: is 61 prime? (PYQ) — and is 341 prime?',
        problem: 'Use base a = 2.',
        steps: [
          { title: '61: write n − 1', desc: '60 = 2² × 15 → k = 2, q = 15' },
          { title: '61: first value', desc: '2¹⁵ mod 61 = 11 (not 1, not 60)' },
          { title: '61: square once (k − 1 = 1)', desc: '11² = 121 mod 61 = 60 = n − 1 → probably prime ✔' },
          { title: '341: write n − 1', desc: '340 = 2² × 85 → q = 85' },
          { title: '341: values', desc: '2⁸⁵ mod 341 = 32; square → 1024 mod 341 = 1, never n − 1 → composite (341 = 11 × 31)' },
        ],
        solution: '61 is probably prime; 341 is composite (Fermat alone would be fooled: 2³⁴⁰ ≡ 1 mod 341). CRT PYQs: x ≡ 2, 3, 2 (mod 3, 5, 7) → 23 · x ≡ 1, 2, 3, 4 (mod 5, 7, 9, 11) → 1731 (M = 3465).',
      },
      pyq: [
        { topic: 'Chinese Remainder Theorem', asked: [
          ['2024', 'State the CRT and find X for X ≡ 2 mod 3, X ≡ 3 mod 5, X ≡ 2 mod 7.'],
          ['2022', 'Find X using CRT: X ≡ 1 mod 5, X ≡ 2 mod 7, X ≡ 3 mod 9, X ≡ 4 mod 11.'],
          ['2021', 'Coins shared among 3 friends leave 2, among 5 leave 3, among 7 leave 2. Smallest number of coins? (Use CRT.)'],
          ['2025', 'State and prove the Chinese Remainder Theorem with its application in cryptography.'],
        ] },
        { topic: 'Miller-Rabin primality', asked: [
          ['2022', 'Write the pseudo-code for Miller–Rabin. Test whether 61 is prime.'],
          ['2021', 'Explain Miller–Rabin using base 2 to test whether 341 is composite.'],
          ['2024', 'Write the pseudocode for Miller–Rabin primality testing.'],
        ] },
      ],
      exam: {
        two: ['Why must the CRT moduli be pairwise coprime?', 'Each Mᵢ = M/mᵢ must have an inverse mod mᵢ; that needs gcd(Mᵢ, mᵢ) = 1, which holds only when the moduli share no factors.'],
        five: [
          'Solve x ≡ 2 (mod 3), x ≡ 3 (mod 5), x ≡ 2 (mod 7).',
          '• M = 105\n• M₁ = 35, M₂ = 21, M₃ = 15\n• y₁ = 2, y₂ = 1, y₃ = 1\n• x = 140 + 63 + 30 = 233 ≡ 23 (mod 105)\n• Check: 23 = 7·3 + 2 = 4·5 + 3 = 3·7 + 2 ✔',
        ],
        ten: [
          'Explain Miller–Rabin with pseudocode and test 61 and 341.',
          '1. Idea: primes have only ±1 as square roots of 1\n2. Pseudocode (n − 1 = 2ᵏq, a^q, squaring loop)\n3. 61 → probably prime (trace)\n4. 341 → composite (trace)\n5. Error probability (1/4)ᵗ, why it beats the Fermat test (Carmichael numbers)\n\nExaminer gives marks for: pseudocode, two full traces, the probability statement.',
        ],
      },
      traps: [
        { mistake: 'Forgetting the final "mod M" in CRT and writing 233', fix: 'The answer is the smallest positive value: 233 − 105 = 128 − 105 = 23.' },
        { mistake: 'Saying Miller–Rabin proves a number prime', fix: 'It proves composite for sure; "prime" is only probable.' },
        { mistake: 'Writing n − 1 = 2ᵏq with q even', fix: 'Keep dividing by 2 until q is odd.' },
      ],
      card: [
        'CRT: M = ∏mᵢ, Mᵢ = M/mᵢ, yᵢ = Mᵢ⁻¹ mod mᵢ, x = Σaᵢ Mᵢ yᵢ mod M',
        '(2,3,2) mod (3,5,7) → 23 · (1,2,3,4) mod (5,7,9,11) → 1731',
        'Miller–Rabin: n−1 = 2ᵏq; a^q; square ≤ k−1 times; n−1 seen → probably prime',
        '61 → probably prime · 341, 561 → composite',
      ],
      quiz: [
        ['For moduli 3, 5, 7 the CRT modulus M is:', ['15', '35', '105', '21'], 2, '3 × 5 × 7.'],
        ['x ≡ 2 (mod 3), x ≡ 3 (mod 5) gives x =', ['8', '13', '5', '2'], 0, '8 = 2·3 + 2 = 5 + 3.'],
        ['In Miller–Rabin for n = 61, n − 1 is written as:', ['2⁴ × 15', '2² × 15', '2 × 30', '2³ × 7'], 1, '60 = 4 × 15.'],
        ['Miller–Rabin can say with certainty that a number is:', ['Prime', 'Composite', 'Carmichael', 'Even'], 1, 'Only the composite verdict is certain.'],
        ['A use of CRT in cryptography is:', ['Faster RSA decryption', 'Making hash collisions', 'Building S-boxes', 'Radix-64'], 0, 'Work mod p and mod q, then combine.'],
      ],
    },
    {
      id: 'cns-m3-4',
      title: 'Groups, Rings, Fields and Finite Fields GF(p), GF(2ⁿ)',
      summary: 'The algebraic structures checklist, why finite fields have pⁿ elements, and polynomial arithmetic in GF(2ⁿ) used inside AES.',
      minutes: 35,
      brief: [
        'Group: one operation with closure, associativity, identity, inverse (+ commutative = abelian)',
        'Ring: two operations; second distributes over the first; Field: second operation also has inverses (except 0)',
        'Finite (Galois) field has pⁿ elements: GF(p) for primes, GF(2ⁿ) for computers',
        'GF(2ⁿ): add = XOR, multiply = polynomial product reduced by an irreducible polynomial',
      ],
      diagram: {
        title: 'Group → Ring → Field',
        mermaid: `flowchart LR
  G["GROUP ⟨S, •⟩<br/>closure · associativity<br/>identity · inverse<br/>(+ commutative = abelian)"] --> R["RING ⟨S, •, □⟩<br/>• is an abelian group<br/>□: closure · associativity<br/>□ distributes over •"]
  R --> F["FIELD<br/>□ also has identity, inverse<br/>(except the • identity, 0)<br/>e.g. GF(p), GF(2ⁿ)"]`,
        hook: '"CAIN" for a group: Closure, Associativity, Identity, iNverse. Add Commutativity → abelian. Two operations → ring. Division works → field.',
      },
      points: `### Group ⟨G, •⟩ — four properties (CAIN)
1. **Closure**, 2. **Associativity**, 3. **Identity**, 4. **Inverse**. 5. Commutative → **abelian group**.
- ⟨Zₙ, +⟩ is an abelian group (identity 0). ⟨Zₙ*, ×⟩ is an abelian group (identity 1).
- Cyclic group: generated by one element (a primitive root).

### Ring ⟨R, +, ×⟩
1. ⟨R, +⟩ is an abelian group.
2. × is closed and associative; **× distributes over +**.
3. Commutative ring: × is also commutative. Example: ⟨Z, +, ×⟩.

### Field ⟨F, +, ×⟩
1. A commutative ring where every non-zero element has a **multiplicative inverse**.
2. Examples: ℚ, ℝ, **Zₚ for prime p**. **Z₆ is not a field** (2 has no inverse).

### Finite fields GF(pⁿ)
1. A finite field must have **pⁿ** elements (Galois).
2. **GF(p)** = Zₚ, arithmetic mod p. Example GF(5): 2⁻¹ = 3, 3⁻¹ = 2, 4⁻¹ = 4.
3. **GF(2ⁿ)**: elements are polynomials of degree < n with 0/1 coefficients (= n-bit strings).
   - **Addition = XOR** (also subtraction).
   - **Multiplication** = polynomial product, then reduce **mod an irreducible polynomial** of degree n.
   - AES uses **GF(2⁸)** with m(x) = x⁸ + x⁴ + x³ + x + 1.`,
      worked: {
        title: 'GF(2⁴) PYQ: multiply (x³ + x² + x + 1) by (x³ + 1), modulus x⁴ + x³ + 1',
        problem: 'Coefficients are bits; adding equal terms cancels.',
        steps: [
          { title: 'Multiply', desc: '(x³ + x² + x + 1)(x³ + 1) = x⁶ + x⁵ + x⁴ + x³ + x³ + x² + x + 1 = x⁶ + x⁵ + x⁴ + x² + x + 1 (the two x³ cancel)' },
          { title: 'Remove x⁶', desc: 'Subtract (= add) x²·(x⁴ + x³ + 1) = x⁶ + x⁵ + x²: (x⁶ + x⁵ + x⁴ + x² + x + 1) + (x⁶ + x⁵ + x²) = x⁴ + x + 1' },
          { title: 'Remove x⁴', desc: 'Add (x⁴ + x³ + 1): (x⁴ + x + 1) + (x⁴ + x³ + 1) = x³ + x — degree is now below 4, stop' },
          { title: 'Same thing in bits (fastest in the exam)', desc: '1110111 ⊕ 1100100 (modulus 11001 shifted left 2) = 0010011 → 10011 ⊕ 11001 = 01010 = x³ + x' },
        ],
        solution: 'Answer: x³ + x. Also from past papers: in GF(2⁴) with modulus x⁴ + x + 1, the inverse of x² + 1 (0101) is x³ + x + 1 (1011); AES fact {57}·{83} = {C1}.',
      },
      pyq: [
        { topic: 'Groups, rings, fields, GF(p), GF(2^n)', asked: [
          ['2024', 'Write short notes on groups, rings, fields and finite fields.'],
          ['2025', 'Utilize groups, rings and fields to explain their importance in cryptographic algorithms.'],
          ['2021', 'Multiply x³ + x² + x + 1 by x³ + 1 using x⁴ + x³ + 1 as modulus.'],
          ['2019', 'Construct GF(2⁴) using the primitive polynomial x⁴ + x + 1.'],
          ['2022', 'Define a group and a ring. Prove that the order of a subgroup of a finite group divides the order of the group.'],
          ['2025', 'Differentiate between GF(p) and GF(2ⁿ). Explain how finite fields are constructed.'],
        ] },
      ],
      exam: {
        two: ['Is ⟨Z₆, +, ×⟩ a field? Why?', 'No. It is a commutative ring, but 2, 3 and 4 have no multiplicative inverse mod 6 because they share a factor with 6. Zₙ is a field only when n is prime.'],
        five: [
          'Define group, ring and field with one example each.',
          '• Group: CAIN properties, ⟨Z₅, +⟩\n• Abelian group: + commutativity\n• Ring: two operations + distributivity, ⟨Z, +, ×⟩\n• Field: multiplicative inverses for non-zero elements, GF(5)\n• Relation diagram group → ring → field',
        ],
        ten: [
          'Explain finite fields GF(p) and GF(2ⁿ) and their use in cryptography.',
          '1. Definition of a field and the pⁿ rule\n2. GF(p): tables for GF(5) addition/multiplication inverses\n3. GF(2ⁿ): polynomial representation, XOR addition\n4. Multiplication with an irreducible polynomial — worked example\n5. Use: AES S-box and MixColumns in GF(2⁸), ECC over GF(p)\n\nExaminer gives marks for: definitions, one GF(p) table, one GF(2ⁿ) multiplication, the AES link.',
        ],
      },
      traps: [
        { mistake: 'Adding polynomial coefficients normally (1 + 1 = 2)', fix: 'In GF(2), 1 + 1 = 0: equal terms cancel. Addition is XOR.' },
        { mistake: 'Calling every ring a field', fix: 'A field needs multiplicative inverses for all non-zero elements.' },
        { mistake: 'Using a reducible modulus polynomial', fix: 'The modulus must be irreducible, or some elements have no inverse.' },
      ],
      card: [
        'Group = CAIN; abelian = + commutative',
        'Ring = 2 ops, distributive · Field = ring + inverses (non-zero)',
        'Finite field size = pⁿ; GF(p) = Zₚ; Z₆ is not a field',
        'GF(2ⁿ): add = XOR, multiply then reduce by irreducible poly; AES: x⁸+x⁴+x³+x+1',
        '(x³+x²+x+1)(x³+1) mod (x⁴+x³+1) = x³ + x',
      ],
      quiz: [
        ['Which is NOT a group property?', ['Closure', 'Distributivity', 'Identity', 'Inverse'], 1, 'Distributivity needs two operations (ring).'],
        ['Zₙ is a field when n is:', ['Even', 'Prime', 'A power of 10', 'Any integer'], 1, 'Then every non-zero element has an inverse.'],
        ['In GF(2ⁿ), addition is:', ['Ordinary addition', 'XOR', 'AND', 'Multiplication'], 1, 'Coefficients are mod 2.'],
        ['The number of elements of a finite field is always:', ['A prime', 'pⁿ for a prime p', 'Even', '256'], 1, 'Galois’ result.'],
        ['AES works in:', ['GF(2⁸)', 'GF(5)', 'Z₂₆', 'GF(3⁴)'], 0, 'Bytes are GF(2⁸) elements.'],
      ],
    },
  ],
  [
    ['gcd(24140, 16762) =', ['34', '17', '68', '2'], 0, 'Euclid’s last non-zero remainder is 34.', 'medium'],
    ['The inverse of 550 mod 1759 is:', ['355', '109', '1759', '550'], 0, 'Extended Euclid table.', 'hard'],
    ['−16 mod 13 =', ['−3', '3', '10', '13'], 2, '−16 + 26 = 10.', 'easy'],
    ['φ(300) =', ['100', '80', '120', '299'], 1, '300 × ½ × ⅔ × ⅘.', 'hard'],
    ['φ(pq) for distinct primes p, q equals:', ['pq', '(p−1)(q−1)', 'p + q', 'pq − 1'], 1, 'Standard result.', 'easy'],
    ['6¹⁰ mod 11 =', ['1', '6', '10', '0'], 0, 'Fermat: a^(p−1) ≡ 1.', 'easy'],
    ['Number of primitive roots of 23:', ['10', '11', '22', '5'], 0, 'φ(22) = 10.', 'medium'],
    ['3 is NOT a primitive root of 11 because:', ['3 is odd', '3⁵ ≡ 1 (mod 11)', '3 > 2', '3 divides 11'], 1, 'Its order is 5, not 10.', 'hard'],
    ['CRT: x ≡ 2 (3), 3 (5), 2 (7) gives:', ['23', '53', '128', '105'], 0, 'M = 105, sum 233 → 23.', 'medium'],
    ['CRT requires the moduli to be:', ['Prime', 'Pairwise coprime', 'Equal', 'Even'], 1, 'Otherwise Mᵢ has no inverse.', 'easy'],
    ['Miller–Rabin on 341 with base 2 says:', ['Prime', 'Probably prime', 'Composite', 'Undecided'], 2, '341 = 11 × 31.', 'medium'],
    ['A Carmichael number such as 561 fools the:', ['Miller–Rabin test', 'Fermat test', 'Euclid algorithm', 'CRT'], 1, 'It passes aⁿ⁻¹ ≡ 1 for coprime a.', 'hard'],
    ['⟨Z₆, +, ×⟩ is:', ['A field', 'A commutative ring but not a field', 'Not a ring', 'A Galois field'], 1, '2 has no inverse mod 6.', 'medium'],
    ['In GF(2), 1 + 1 =', ['2', '1', '0', '−1'], 2, 'Mod 2.', 'easy'],
    ['(x³+x²+x+1)(x³+1) mod (x⁴+x³+1) in GF(2⁴) is:', ['x³ + x', 'x² + 1', 'x³ + x² + 1', 'x + 1'], 0, 'Verified by bit division.', 'hard'],
    ['The AES irreducible polynomial is:', ['x⁸ + x⁴ + x³ + x + 1', 'x⁴ + x + 1', 'x⁸ + 1', 'x⁵ + x³ + 1'], 0, 'm(x) for GF(2⁸).', 'medium'],
    ['A group in which a • b = b • a for all a, b is called:', ['Cyclic', 'Abelian', 'Finite', 'Ring'], 1, 'Commutative group.', 'easy'],
    ['Which theorem makes RSA decryption return the original message?', ['Euler’s theorem', 'Pythagoras', 'Birthday paradox', 'Kerckhoffs'], 0, 'M^(1 + kφ(n)) ≡ M.', 'medium'],
  ]
);
