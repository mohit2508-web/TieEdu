// Module 7 — Message Authentication & MAC (Term 2, slides 10–17)
import { cnsModule } from './helpers';
import { table } from '../nineBlocks';

export const module7 = cnsModule(
  7,
  'Message Authentication & MAC',
  'The eight network attacks and which defence handles each, the three authenticator functions, message encryption, MAC configurations, MAC brute-force analysis and requirements, and HMAC/CMAC.',
  [
    {
      id: 'cns-m7-1',
      title: 'Authentication Requirements and Authenticator Functions',
      summary: 'Eight attacks on network messages, which measure covers each, and the three ways to produce an authenticator — with message encryption in detail.',
      minutes: 30,
      brief: [
        '8 attacks: disclosure, traffic analysis, masquerade, content / sequence / timing modification, source and destination repudiation',
        '1–2 → message privacy · 3–6 → message authentication · 7 → digital signature · 8 → signature + protocols',
        'Two levels: a lower-level function produces the authenticator; a higher-level protocol uses it to verify',
        'Three authenticators: message encryption, MAC, hash function',
      ],
      diagram: {
        title: 'Which measure handles which attack',
        mermaid: `flowchart LR
  A1["1 Disclosure<br/>2 Traffic analysis"] --> P["Message privacy<br/>(encryption)"]
  A2["3 Masquerade<br/>4 Content modification<br/>5 Sequence modification<br/>6 Timing modification"] --> M["Message authentication<br/>(MAC / hash)"]
  A3["7 Source repudiation"] --> S["Digital signature"]
  A4["8 Destination repudiation"] --> SP["Digital signature<br/>+ protocols"]`,
        hook: '"2-4-1-1": two privacy attacks, four authentication attacks, one for signatures, one for signatures plus a protocol.',
      },
      points: `### The 8 attacks (Term 2 slide 10)
1. **Disclosure** — contents released to someone without the key.
2. **Traffic analysis** — pattern of traffic discovered.
3. **Masquerade** — fraudulent message claiming a false source (or fake acknowledgement).
4. **Content modification** — insert, delete, transpose or change content.
5. **Sequence modification** — insert, delete or reorder messages in a sequence.
6. **Timing modification** — delay or replay messages.
7. **Source repudiation** — sender denies sending.
8. **Destination repudiation** — receiver denies receiving.

### Authentication functions
1. **Message encryption** — the ciphertext itself is the authenticator.
2. **MAC** — C(K, M): a fixed-length value from the message and a shared secret key.
3. **Hash function** — H(M): fixed-length value from the message alone (needs protection to authenticate).

### Message encryption as authenticator
- **Symmetric** E(K, M): gives **confidentiality and authentication** (only A and B know K) — but the receiver needs a way to recognise valid plaintext (structure, checksum/FCS added before encryption).
- **Public key, sender's private key** E(PRa, M): gives **authentication and signature**, **no confidentiality** (anyone can decrypt with PUa).
- **E(PUb, E(PRa, M))**: confidentiality + authentication + signature, but four public-key operations per message.`,
      extras: [
        table('Message encryption — what each use gives', ['Use', 'Confidentiality', 'Authentication', 'Signature (non-repudiation)'], [
          ['E(K, M) symmetric', 'Yes', 'Yes (shared key)', 'No'],
          ['E(PUb, M)', 'Yes', 'No', 'No'],
          ['E(PRa, M)', 'No', 'Yes', 'Yes'],
          ['E(PUb, E(PRa, M))', 'Yes', 'Yes', 'Yes'],
        ]),
      ],
      pyq: [
        { topic: 'MAC: concept, requirements, MAC vs hash', asked: [
          ['2022', 'Define message authentication. What two levels of functionality comprise a message authentication or digital signature mechanism? What approaches produce message authentication?'],
          ['2024', 'Classify the attacks that are addressed by message authentication.'],
          ['2025', 'Explain the three classes of authentication functions.'],
          ['2023', 'List the authentication message requirements.'],
          ['2024', 'Explain message encryption using symmetric and public key techniques in detail.'],
        ] },
      ],
      exam: {
        two: ['List the requirements for message authentication.', 'Protection against: disclosure, traffic analysis, masquerade, content modification, sequence modification, timing modification, source repudiation and destination repudiation.'],
        five: [
          'What are the three classes of authentication functions?',
          '• Two levels (authenticator + protocol)\n• Message encryption: symmetric and public-key variants\n• MAC: C(K, M) appended\n• Hash: H(M), must be protected\n• One line on what each gives',
        ],
        ten: [
          'Explain message encryption as an authentication function with diagrams.',
          '1. The 8 attacks and the 4 groups of measures\n2. Diagram: symmetric E(K, M) — confidentiality + authentication\n3. Diagram: E(PRa, M) — authentication + signature\n4. Diagram: E(PUb, E(PRa, M)) — all three\n5. Problem of recognising valid plaintext, internal vs external error control (FCS)\n6. Comparison table\n\nExaminer gives marks for: diagrams with keys labelled, the table, the recognition problem.',
        ],
      },
      traps: [
        { mistake: 'Saying E(PRa, M) gives confidentiality', fix: 'Anyone can decrypt it with Alice’s public key — it gives authentication and signature only.' },
        { mistake: 'Putting replay under "privacy"', fix: 'Replay is timing/sequence modification → message authentication.' },
      ],
      card: [
        '8 attacks: disclosure, traffic analysis | masquerade, content, sequence, timing | source rep. | destination rep.',
        'Privacy (1–2) · authentication (3–6) · signature (7) · signature + protocol (8)',
        'Authenticators: message encryption, MAC, hash',
        'E(K,M): conf + auth · E(PRa,M): auth + sign · E(PUb,E(PRa,M)): all',
      ],
      quiz: [
        ['Replaying an old message is which attack class?', ['Disclosure', 'Timing modification', 'Traffic analysis', 'Source repudiation'], 1, 'Delay or replay = timing.'],
        ['Source repudiation is countered by:', ['Encryption', 'MAC', 'Digital signature', 'Firewall'], 2, 'Only the signer’s private key could have signed.'],
        ['E(PRa, M) provides:', ['Confidentiality only', 'Authentication and signature', 'Nothing', 'Confidentiality and signature'], 1, 'Anyone can read it with PUa.'],
        ['Which is NOT an authenticator function?', ['Message encryption', 'MAC', 'Hash function', 'Compression'], 3, 'Three classes only.'],
        ['Attacks 3–6 are handled by:', ['Message privacy', 'Message authentication', 'Destination signature', 'Traffic padding'], 1, 'Masquerade and modifications.'],
      ],
    },
    {
      id: 'cns-m7-2',
      title: 'Message Authentication Code (MAC)',
      summary: 'MAC = C(K, M); the three MAC configurations, brute-force analysis (2^(k−n) matching keys), requirements, and MAC vs hash.',
      minutes: 35,
      brief: [
        'MAC = C(K, M): fixed-size block from message + shared secret key, appended to M',
        'Three uses: authentication only; MAC then encrypt (auth tied to plaintext); encrypt then MAC (auth tied to ciphertext)',
        'Key search with k > n: on average 2^(k−n) keys match one (M, MAC) pair → several pairs needed',
        'A MAC gives integrity + authentication, but NOT non-repudiation (both sides share K)',
      ],
      diagram: {
        title: 'MAC for authentication',
        mermaid: `flowchart LR
  M["M"] --> C1["C(K, M)"]
  K1["K"] --> C1
  M --> CAT["M ‖ MAC"]
  C1 --> CAT
  CAT -->|network| R["Receiver"]
  R --> C2["C(K, M) again"]
  K2["K"] --> C2
  C2 --> CMP{"Compare with received MAC"}
  R --> CMP
  CMP -->|equal| OK["Authentic & unchanged"]`,
        hook: '"Compute, attach, recompute, compare." Encryption placement: (b) MAC inside the encryption, (c) MAC over the ciphertext.',
      },
      points: `### Three configurations (Term 2 slide 15)
1. **(a) Authentication only:** send M ‖ C(K, M).
2. **(b) Authentication + confidentiality, tied to plaintext:** E(K₂, [M ‖ C(K₁, M)]).
3. **(c) Authentication + confidentiality, tied to ciphertext:** E(K₂, M) ‖ C(K₁, E(K₂, M)).

### Brute-force analysis (slide 16)
1. Key size **k**, MAC size **n**, k > n.
2. With one known (M₁, MAC₁) the attacker computes C(Kᵢ, M₁) for all 2ᵏ keys.
3. There are only 2ⁿ MAC values, so about **2ᵏ / 2ⁿ = 2^(k−n)** keys give a match.
4. A second pair cuts this to 2^(k−2n), and so on → the attack needs about **⌈k/n⌉ rounds**.
- Example: k = 56, n = 32 → 2²⁴ ≈ 16.7 million candidate keys after the first pair.
- Overall brute-force effort on a MAC = **min(2ᵏ, 2ⁿ)** (attack the key or guess the MAC).

### Requirements of a MAC (slide 17)
1. Seeing M and C(K, M), it is infeasible to construct M′ with **C(K, M′) = C(K, M)**.
2. C(K, M) is **uniformly distributed**: for random M, M′, Pr[C(K, M) = C(K, M′)] = **2⁻ⁿ**.
3. If M′ is a known transformation of M, Pr[C(K, M) = C(K, M′)] = 2⁻ⁿ too.

### Uses of a MAC (2-mark list)
Same message to many receivers (one checks) · heavy-load receiver checks randomly · authenticate programs · SNMP · when only authentication (not secrecy) is needed.`,
      extras: [
        table('MAC vs hash function', ['Point', 'MAC', 'Hash'], [
          ['Inputs', 'Message + secret key', 'Message only'],
          ['Output', 'Fixed-size MAC', 'Fixed-size digest'],
          ['Gives', 'Integrity + authentication', 'Integrity only (if the digest is protected)'],
          ['Key', 'Shared symmetric key', 'None'],
          ['Example', 'HMAC, CMAC', 'SHA-512, MD5'],
          ['Non-repudiation', 'No', 'No (needs a signature)'],
        ]),
      ],
      worked: {
        title: 'How many keys survive a MAC key search?',
        problem: 'Key k = 80 bits, MAC n = 32 bits. The attacker has three (message, MAC) pairs.',
        steps: [
          { title: 'After pair 1', desc: '2^(80−32) = 2⁴⁸ keys still match' },
          { title: 'After pair 2', desc: '2^(48−32) = 2¹⁶ keys' },
          { title: 'After pair 3', desc: '2^(16−32) < 1 → a single key remains (the right one)' },
        ],
        solution: 'Three pairs (≈ ⌈80/32⌉) are enough to pin down the key, but the first step still costs 2⁸⁰ MAC computations, so the key length decides the effort.',
      },
      pyq: [
        { topic: 'MAC: concept, requirements, MAC vs hash', asked: [
          ['2024', 'Discuss the message authentication code (MAC). Also give the use of authentication requirements in MAC.'],
          ['2023', 'Explain how message authentication is performed by MAC with neat diagrams.'],
          ['2021', 'Differentiate between a hash code and a message authentication code (MAC).'],
          ['2020', 'Are MDC and MAC the same? Justify. Brief the requirements of a hash function.'],
          ['2024', 'List the uses of MAC.'],
          ['2025', 'Summarize three classes of MAC.'],
        ] },
      ],
      exam: {
        two: ['Differentiate MAC and hash function.', 'A MAC takes the message and a secret key and gives integrity plus authentication; a hash takes only the message and gives a digest that provides integrity only when it is protected.'],
        five: [
          'Explain the requirements of a MAC function.',
          '• Definition C(K, M)\n• Requirement 1: no forgery of M′ with same MAC\n• Requirement 2: uniform, 2⁻ⁿ collision chance\n• Requirement 3: transformations of M do not help\n• Why: brute force 2^(k−n) analysis',
        ],
        ten: [
          'Explain MAC with its three uses (diagrams), brute-force analysis and requirements.',
          '1. Definition and notation\n2. Three diagrams: (a) auth only, (b) MAC then encrypt, (c) encrypt then MAC\n3. Key-space attack: 2^(k−n), multiple rounds\n4. MAC-space attack: 2ⁿ, overall min(2ᵏ, 2ⁿ)\n5. Requirements\n6. MAC vs hash table; no non-repudiation\n\nExaminer gives marks for: three diagrams, the 2^(k−n) argument, requirements.',
        ],
      },
      traps: [
        { mistake: 'Saying a MAC gives non-repudiation', fix: 'Both parties hold K, so either could have produced the MAC.' },
        { mistake: 'Writing 2^(n−k) for the number of matching keys', fix: 'Keys / MAC values = 2ᵏ / 2ⁿ = 2^(k−n).' },
        { mistake: 'Calling a MAC "encryption"', fix: 'A MAC need not be reversible — it is a checksum with a key.' },
      ],
      card: [
        'MAC = C(K, M), appended; receiver recomputes and compares',
        '(a) M‖C(K,M) · (b) E(K2, M‖C(K1,M)) · (c) E(K2,M)‖C(K1,E(K2,M))',
        '2^(k−n) keys match one pair; effort min(2ᵏ, 2ⁿ)',
        'Requirements: no forgery, uniform 2⁻ⁿ, transformations don’t help',
        'MAC: integrity + auth, no non-repudiation',
      ],
      quiz: [
        ['A MAC is computed from:', ['The message only', 'The message and a shared secret key', 'The private key', 'The IV only'], 1, 'C(K, M).'],
        ['With k = 56 and n = 32, about how many keys match one MAC pair?', ['2⁵⁶', '2²⁴', '2³²', '2⁸⁸'], 1, '2^(56−32).'],
        ['Which property does a MAC NOT provide?', ['Integrity', 'Authentication', 'Non-repudiation', 'Detection of modification'], 2, 'Key is shared.'],
        ['In configuration (c), the MAC is computed over:', ['The plaintext', 'The ciphertext', 'The key', 'The hash'], 1, 'Encrypt then MAC.'],
        ['Brute-force effort on a MAC is:', ['max(2ᵏ, 2ⁿ)', 'min(2ᵏ, 2ⁿ)', '2^(k+n)', '2^(n/2)'], 1, 'Attacker takes the easier route.'],
      ],
    },
    {
      id: 'cns-m7-3',
      title: 'HMAC and CMAC',
      summary: 'HMAC builds a MAC from any hash with ipad/opad; CMAC builds one from a block cipher in CBC with two subkeys.',
      minutes: 30,
      brief: [
        'HMAC(K, M) = H[(K⁺ ⊕ opad) ‖ H[(K⁺ ⊕ ipad) ‖ M]]',
        'ipad = 0x36 repeated, opad = 0x5C repeated; K⁺ = key padded to the hash block size',
        'HMAC is as secure as the underlying hash’s compression function; used in TLS, IPSec',
        'CMAC: CBC-MAC with AES/3DES, final block XORed with subkey K1 (full block) or K2 (padded)',
      ],
      diagram: {
        title: 'HMAC structure',
        mermaid: `flowchart TB
  K["K⁺ (key padded to b bits)"] --> XI(("⊕ ipad"))
  XI --> S1["Sᵢ ‖ M"]
  M["Message M"] --> S1
  S1 --> H1["Hash H (inner)"]
  K --> XO(("⊕ opad"))
  XO --> S2["Sₒ ‖ inner hash"]
  H1 --> S2
  S2 --> H2["Hash H (outer)"]
  H2 --> OUT["HMAC (n bits)"]`,
        hook: '"Inner with ipad 36, outer with opad 5C — hash twice." Remember 36 → in, 5C → out (5C = "Seal Closed").',
      },
      points: `### HMAC design objectives (PYQ list)
1. Use available **hash functions without modification**.
2. Allow easy **replacement** of the hash (SHA-1 → SHA-256).
3. Keep the hash's **performance**.
4. Handle **keys simply**.
5. Have a **well-understood cryptographic analysis** of its strength.

### HMAC algorithm
1. Pad K on the right with zeros to **b bits** (hash block size; 512 for SHA-1/256, 1024 for SHA-512) → **K⁺**. (Keys longer than b are hashed first.)
2. **Sᵢ = K⁺ ⊕ ipad** (00110110 repeated).
3. Hash **Sᵢ ‖ M** → inner digest.
4. **Sₒ = K⁺ ⊕ opad** (01011100 repeated).
5. Hash **Sₒ ‖ inner digest** → **HMAC**.
- Security: breaking HMAC needs a forgery on the compression function or a birthday attack with ~2^(n/2) messages **under the same key** — impractical.

### CMAC (cipher-based MAC, NIST SP 800-38B)
1. Derive subkeys: L = E(K, 0ⁿ); **K1 = L·x**, **K2 = L·x²** (shift left, conditional XOR with a constant).
2. Run CBC over the message blocks with IV = 0.
3. Last block: XOR with **K1** if it is complete, else pad (10…0) and XOR with **K2**.
4. MAC = the last cipher block (or its leftmost bits).
- Fixes the weakness of plain CBC-MAC for variable-length messages.`,
      pyq: [
        { topic: 'HMAC / CMAC', asked: [
          ['2023', 'Write short notes on (a) HMAC (b) CMAC.'],
          ['2024', 'Discuss HMAC and CMAC in detail.'],
          ['2022', 'List and briefly describe the design objectives for HMAC.'],
          ['2024', 'Discuss the objectives of HMAC and its security.'],
          ['2022', 'Define CMAC.'],
        ] },
      ],
      exam: {
        two: ['Define CMAC.', 'Cipher-based MAC: CBC-mode encryption of the message with a block cipher (AES/3DES) and IV = 0, where the final block is XORed with subkey K1 or K2 before encryption; the last output block is the MAC.'],
        five: [
          'List the design objectives of HMAC and write its formula.',
          '• 5 objectives\n• HMAC = H[(K⁺ ⊕ opad) ‖ H[(K⁺ ⊕ ipad) ‖ M]]\n• ipad 0x36, opad 0x5C\n• Used in IPSec, TLS',
        ],
        ten: [
          'Explain HMAC and CMAC with diagrams.',
          '1. Why build MACs from hashes / block ciphers\n2. HMAC objectives, diagram, steps, security argument\n3. CMAC subkey generation, diagram for complete and padded last block\n4. Comparison: HMAC (hash-based, fast in software) vs CMAC (block-cipher-based, reuses AES hardware)\n\nExaminer gives marks for: both diagrams, the HMAC formula, K1/K2 rule.',
        ],
      },
      traps: [
        { mistake: 'Swapping ipad and opad', fix: 'ipad (0x36) is inner, opad (0x5C) is outer.' },
        { mistake: 'Writing HMAC as H(K ‖ M)', fix: 'Simple keyed hashes are vulnerable to length extension; HMAC hashes twice with ipad/opad.' },
        { mistake: 'Using K2 for a complete final block in CMAC', fix: 'K1 for complete, K2 for padded.' },
      ],
      card: [
        'HMAC = H[(K⁺⊕opad) ‖ H[(K⁺⊕ipad) ‖ M]]; ipad 36, opad 5C',
        'HMAC objectives: reuse hash, swap hash, keep speed, simple keys, provable',
        'CMAC: CBC with IV 0; last block ⊕ K1 (full) or K2 (padded)',
        'K1 = L·x, K2 = L·x², L = E(K, 0)',
      ],
      quiz: [
        ['ipad in HMAC is:', ['0x5C repeated', '0x36 repeated', 'All zeros', 'The key'], 1, 'Inner pad.'],
        ['How many times is the hash applied in HMAC?', ['Once', 'Twice', 'Three times', '16 times'], 1, 'Inner and outer.'],
        ['CMAC is based on:', ['A hash function', 'A block cipher in CBC mode', 'RSA', 'Diffie–Hellman'], 1, 'Cipher-based MAC.'],
        ['In CMAC, a padded last block is XORed with:', ['K1', 'K2', 'IV', 'opad'], 1, 'K2 for incomplete blocks.'],
        ['Which is an HMAC design objective?', ['Modify the hash', 'Use existing hash functions without modification', 'Need a public key', 'Avoid keys'], 1, 'Reuse unchanged hashes.'],
      ],
    },
  ],
  [
    ['Content modification, sequence modification and timing modification are countered by:', ['Message privacy', 'Message authentication', 'Destination signature', 'Traffic analysis'], 1, 'Attacks 3–6.', 'easy'],
    ['Destination repudiation requires:', ['Encryption only', 'MAC only', 'Digital signature plus protocols', 'Firewall'], 2, 'Slide 11.', 'medium'],
    ['E(K, M) with a shared symmetric key gives:', ['Confidentiality and authentication', 'Signature', 'Nothing', 'Only integrity'], 0, 'Only A and B know K.', 'easy'],
    ['E(PUb, E(PRa, M)) provides:', ['Only confidentiality', 'Only signature', 'Confidentiality, authentication and signature', 'Nothing'], 2, 'Both layers.', 'medium'],
    ['k = 64, n = 32. Keys matching one (M, MAC) pair ≈', ['2³²', '2⁶⁴', '2⁹⁶', '2¹⁶'], 0, '2^(k−n).', 'medium'],
    ['MAC requirement: for random M, M′, Pr[C(K,M) = C(K,M′)] =', ['2⁻ᵏ', '2⁻ⁿ', '½', '0'], 1, 'Uniform distribution.', 'hard'],
    ['A MAC cannot provide non-repudiation because:', ['It is too short', 'Sender and receiver share the same key', 'It uses hashing', 'It is public'], 1, 'Either party could create it.', 'easy'],
    ['Encrypt-then-MAC computes the MAC over:', ['Plaintext', 'Ciphertext', 'Key', 'IV'], 1, 'Configuration (c).', 'medium'],
    ['HMAC opad value is:', ['0x36', '0x5C', '0x00', '0xFF'], 1, 'Outer pad.', 'medium'],
    ['HMAC formula is:', ['H(K ‖ M)', 'H[(K⁺⊕opad) ‖ H[(K⁺⊕ipad) ‖ M]]', 'E(K, H(M))', 'H(M) ⊕ K'], 1, 'Nested hash.', 'medium'],
    ['K⁺ in HMAC is the key padded to:', ['n bits (digest size)', 'b bits (hash block size)', '56 bits', '128 bits always'], 1, 'Block size.', 'hard'],
    ['CMAC full final block is XORed with:', ['K1', 'K2', 'L', 'opad'], 0, 'K1 complete, K2 padded.', 'hard'],
    ['Overall brute-force effort on a MAC algorithm is:', ['min(2ᵏ, 2ⁿ)', 'max(2ᵏ, 2ⁿ)', '2^(n/2)', '2ᵏ⁺ⁿ'], 0, 'Slide 24.', 'medium'],
    ['Which is the authenticator in "message encryption"?', ['The key', 'The ciphertext of the whole message', 'A hash', 'A timestamp'], 1, 'Slide 12.', 'easy'],
    ['A plain hash H(M) appended to M (unprotected) provides:', ['Authentication', 'Protection only against accidental errors', 'Signature', 'Confidentiality'], 1, 'An attacker can recompute it.', 'medium'],
    ['HMAC is used in:', ['IPSec and TLS', 'RC4 only', 'Caesar cipher', 'DES key schedule'], 0, 'Standard MAC.', 'easy'],
    ['Traffic analysis is handled by:', ['Message privacy measures', 'Digital signature', 'MAC', 'Hash'], 0, 'Attacks 1–2.', 'easy'],
    ['Number of rounds a MAC key search needs is about:', ['⌈k/n⌉', 'k·n', 'n/k', '1'], 0, 'Each pair removes n bits.', 'hard'],
  ]
);
