// Module 12 — Digital Signatures (Term 2, slides 60–88). All numbers verified by script.
import { cnsModule } from './helpers';
import { table } from '../nineBlocks';

export const module12 = cnsModule(
  12,
  'Digital Signatures',
  'Conventional vs digital signatures, the signing process and keys, signing the digest, services and non-repudiation, direct vs arbitrated signatures, and the RSA, ElGamal and DSS schemes with worked numbers.',
  [
    {
      id: 'cns-m12-1',
      title: 'Digital Signature: Concept, Process and Keys',
      summary: 'How a digital signature differs from an ink signature (inclusion, verification, relationship, duplicity), the sign/verify process, and why the sender’s keys are used.',
      minutes: 30,
      brief: [
        'Sender signs with her PRIVATE key; receiver verifies with the sender’s PUBLIC key',
        'Cryptosystem uses the receiver’s key pair; a digital signature uses the sender’s key pair',
        'Differences from conventional: separate (not included), verified by algorithm, one-to-one with the message, copies indistinguishable',
        'Usually the digest h(M) is signed, not the whole message',
      ],
      diagram: {
        title: 'Signing the digest',
        mermaid: `flowchart LR
  M["M"] --> H1["Hash"] --> S["Sign with Alice's PRIVATE key"] --> SIG["S"]
  M --> NET["send (M, S)"]
  SIG --> NET
  NET --> H2["Bob: Hash(M)"]
  NET --> V["Verify S with Alice's PUBLIC key"]
  H2 --> V
  V --> OK{"match → accept"}`,
        hook: '"Sign with mine, check with mine": the SENDER’s private key signs, the SENDER’s public key verifies.',
      },
      points: `### Conventional vs digital (slides 61–65)
| Point | Conventional | Digital |
|---|---|---|
| **Inclusion** | Part of the document | Sent as a separate value |
| **Verification** | Compare with signature on file | Apply a verifying algorithm to (M, S) |
| **Relationship** | One signature → many documents | One-to-one: a new signature for every message |
| **Duplicity** | Copy distinguishable from the original | No distinction unless a time factor is included |

### Process (slides 66–70)
1. Alice runs the **signing algorithm** on M (or h(M)) with **her private key** → S.
2. She sends **(M, S)**.
3. Bob runs the **verifying algorithm** on (M, S) with **Alice's public key**; true → accept.
4. **Signing the digest**: the message is long, public-key operations are slow → sign h(M). Security then also depends on the **hash strength**.

### Requirements of a digital signature (PYQ list)
1. Must depend on the message being signed.
2. Must use information unique to the sender (prevents forgery and denial).
3. Easy to produce, recognise and verify.
4. Computationally infeasible to forge (new message for an existing signature, or a fake signature for a message).
5. Practical to store a copy.

### Direct vs arbitrated (PYQ)
- **Direct**: only sender and receiver. Weakness: sender may claim the private key was stolen; needs timestamps.
- **Arbitrated**: every signed message goes through a trusted **arbiter** that checks and dates it (slide 74, trusted center). Fixes denial but the arbiter must be trusted.`,
      pyq: [
        { topic: 'Digital signature: concept, requirements, services', asked: [
          ['2021', 'Differentiate between direct and arbitrated digital signatures.'],
          ['2021', 'What are the requirements for a digital signature? Briefly explain direct and arbitrated digital signatures.'],
          ['2024', 'What is a digital signature? Explain how it is created at the sender end and verified at the receiver end; differentiate digital signature from digital certificate.'],
          ['2017', 'Compare and contrast a conventional ink-based signature and a digital signature.'],
          ['2021', 'Draw the functional diagram of RSA-based digital signature.'],
          ['2019', 'Can a digital signature be forged?'],
        ] },
      ],
      exam: {
        two: ['Which keys are used in a digital signature?', 'The sender’s key pair: she signs with her private key and anyone verifies with her public key (a cryptosystem uses the receiver’s key pair instead).'],
        five: [
          'Differentiate conventional and digital signatures.',
          '• Table: inclusion, verification, relationship, duplicity\n• One line on why a digital signature is one-to-one (depends on M)',
        ],
        ten: [
          'Explain the digital signature process with diagrams; state its requirements and compare direct and arbitrated signatures.',
          '1. Process diagram (signing and verifying)\n2. Need for keys (sender’s pair)\n3. Signing the digest diagram\n4. Requirements (5)\n5. Direct vs arbitrated with weaknesses\n\nExaminer gives marks for: both diagrams, correct keys, requirements, the comparison.',
        ],
      },
      traps: [
        { mistake: 'Signing with the receiver’s public key', fix: 'Signatures use the sender’s private key.' },
        { mistake: 'Saying a digital signature gives confidentiality', fix: 'M is sent in clear; add encryption for privacy.' },
      ],
      card: [
        'Sign: sender PRIVATE key · verify: sender PUBLIC key',
        'Differences: inclusion, verification, relationship (1:1), duplicity',
        'Sign the digest h(M) — speed; security then needs a strong hash',
        'Direct (2 parties) vs arbitrated (trusted arbiter)',
      ],
      quiz: [
        ['Bob verifies Alice’s signature with:', ['Bob’s private key', 'Alice’s public key', 'Alice’s private key', 'A shared key'], 1, 'Sender’s public key.'],
        ['A digital signature relationship with a message is:', ['One-to-many', 'One-to-one', 'Many-to-one', 'None'], 1, 'Depends on M.'],
        ['Why is the digest signed instead of the message?', ['Hashes are secret', 'Public-key operations on long messages are slow', 'It gives confidentiality', 'Messages cannot be signed'], 1, 'Efficiency.'],
        ['An arbitrated signature uses:', ['Only sender and receiver', 'A trusted third party', 'No keys', 'Symmetric only'], 1, 'Arbiter.'],
        ['Digital signatures do NOT provide:', ['Authentication', 'Integrity', 'Non-repudiation', 'Confidentiality'], 3, 'Needs encryption.'],
      ],
    },
    {
      id: 'cns-m12-2',
      title: 'Services of Digital Signatures and Attacks on Them',
      summary: 'Message authentication, integrity and non-repudiation (via a trusted centre), adding confidentiality, and the attack/forgery types.',
      minutes: 25,
      brief: [
        'Direct services: message authentication, message integrity, non-repudiation',
        'Non-repudiation is made firm with a trusted centre that verifies, stores and re-signs',
        'Confidentiality needs an extra encryption layer: sign with PRa, then encrypt with PUb',
        'Attacks: key-only, known-message, chosen-message → forgeries: existential, selective, universal, total break',
      ],
      diagram: {
        title: 'Adding confidentiality (Fig. 13.5)',
        mermaid: `flowchart LR
  M["M"] --> SG["Sign with Alice's PRIVATE key"]
  SG --> EN["Encrypt (M, S) with Bob's PUBLIC key"]
  EN --> NET["Encrypted (M, S)"]
  NET --> DE["Decrypt with Bob's PRIVATE key"]
  DE --> VF["Verify with Alice's PUBLIC key"]
  VF --> OUT["M accepted"]`,
        hook: '"Sign inside, encrypt outside." Alice’s keys for the signature, Bob’s keys for the envelope.',
      },
      points: `### Services (slides 71–75)
1. **Message authentication** — Alice's public key verifies it, so Alice sent it.
2. **Message integrity** — a changed message gives a different signature check.
3. **Non-repudiation** — Alice cannot deny. Made firm with a **trusted centre** (Fig. 13.4): Alice sends (M, S_A) to the centre, which verifies with her public key, **keeps a copy**, and sends (M, S_T) signed with its own key to Bob. In a dispute the centre shows the stored copy.
4. **Confidentiality** — **not** provided; add encryption (Fig. 13.5).

### Attack types on signatures
1. **Key-only** — attacker has only the public key.
2. **Known-message** — has some message/signature pairs.
3. **Chosen-message** — gets chosen messages signed.

### Forgery types
- **Existential** — forges a signature on some (random) message.
- **Selective** — forges for a chosen message.
- **Universal** — can sign any message.
- **Total break** — recovers the private key.`,
      pyq: [
        { topic: 'Digital signature: concept, requirements, services', asked: [
          ['2024', 'Write the services provided by digital signature.'],
          ['2022', 'Discuss the various services provided by digital signature.'],
          ['2025', 'Explain the attacks related to digital signature.'],
          ['2021', 'How does a digital signature differ from authentication protocols?'],
          ['2025', 'Relate how a digital signature ensures security.'],
        ] },
      ],
      exam: {
        two: ['List the services provided by digital signature.', 'Message authentication, message integrity and non-repudiation. Confidentiality is not provided and needs extra encryption.'],
        five: [
          'Explain how non-repudiation is achieved with a trusted centre.',
          '• Fig. 13.4 diagram\n• Steps: Alice → centre (verify, store) → Bob (centre’s signature)\n• Dispute resolution with stored copy\n• Note: signature alone gives non-repudiation only if the private key is protected',
        ],
        ten: [
          'Explain the services of a digital signature and how confidentiality is added; list attacks on signatures.',
          '1. Authentication, integrity, non-repudiation with one line each\n2. Trusted-centre diagram\n3. Confidentiality diagram (sign then encrypt)\n4. Attack types and forgery types\n\nExaminer gives marks for: both diagrams, all services, attack/forgery lists.',
        ],
      },
      traps: [
        { mistake: 'Encrypting with Alice’s key in Fig. 13.5', fix: 'The outer encryption uses Bob’s public key.' },
        { mistake: 'Listing confidentiality as a signature service', fix: 'It is explicitly not provided.' },
      ],
      card: [
        'Services: authentication, integrity, non-repudiation (no confidentiality)',
        'Trusted centre verifies, stores, re-signs → firm non-repudiation',
        'Confidentiality: sign with PRa, then encrypt with PUb',
        'Attacks: key-only, known-message, chosen-message',
        'Forgeries: existential, selective, universal, total break',
      ],
      quiz: [
        ['To add confidentiality to a signed message, encrypt with:', ['Alice’s private key', 'Bob’s public key', 'Alice’s public key', 'No key'], 1, 'Only Bob can open.'],
        ['The trusted centre in Fig. 13.4 signs the message to Bob with:', ['Alice’s key', 'Its own private key', 'Bob’s key', 'A MAC'], 1, 'S_T.'],
        ['An attacker who can get chosen messages signed mounts a:', ['Key-only attack', 'Chosen-message attack', 'Known-message attack', 'Replay'], 1, 'Definition.'],
        ['Recovering the private key is called:', ['Existential forgery', 'Total break', 'Selective forgery', 'Replay'], 1, 'Strongest.'],
        ['Which is a direct service of a digital signature?', ['Confidentiality', 'Integrity', 'Availability', 'Compression'], 1, 'Changed M fails.'],
      ],
    },
    {
      id: 'cns-m12-3',
      title: 'RSA and ElGamal Digital Signature Schemes',
      summary: 'RSA signing S = Mᵈ and verifying M′ = Sᵉ with the textbook example, signing the digest, and ElGamal signatures with a small worked example and the "different signature each time" property.',
      minutes: 35,
      brief: [
        'RSA: S = Mᵈ mod n (private), verify M′ = Sᵉ mod n and compare with M',
        'Example 13.1: M = 19070 → S = 210625; verify 210625³¹³ mod 784319 = 19070',
        'ElGamal: S₁ = e₁ʳ mod p, S₂ = (M − d·S₁)·r⁻¹ mod (p − 1); verify e₁ᴹ ≡ e₂^S₁·S₁^S₂ (mod p)',
        'ElGamal signatures of the same message differ each time (random r)',
      ],
      diagram: {
        title: 'ElGamal digital signature (Fig. 13.10)',
        mermaid: `flowchart LR
  subgraph SIGN["Alice signs (private d, random r)"]
    S1["S1 = e1^r mod p"]
    S2["S2 = (M − d·S1)·r⁻¹ mod (p − 1)"]
  end
  SIGN -->|"(M, S1, S2)"| VER
  subgraph VER["Bob verifies with (e1, e2, p)"]
    V1["V1 = e1^M mod p"]
    V2["V2 = e2^S1 · S1^S2 mod p"]
    C{"V1 = V2 → accept"}
  end`,
        hook: 'RSA signature = "RSA decryption run on the message". ElGamal: "S₁ from r, S₂ from M, d, S₁ and r⁻¹ — mod p − 1".',
      },
      points: `### RSA digital signature (slides 77–81)
1. Keys exactly as RSA: d private; e, n public.
2. **Sign**: S = Mᵈ mod n. **Verify**: M′ = Sᵉ mod n; accept if M′ ≡ M.
3. **On the digest**: D = h(M), S = Dᵈ mod n; Bob checks Sᵉ mod n = h(M). Security then also depends on the hash.
4. Weakness without hashing: multiplicative forgery (S₁·S₂ is a valid signature on M₁·M₂).

### ElGamal digital signature (slides 82–83)
1. Keys as in the ElGamal cryptosystem: public (e₁, e₂, p), private d.
2. **Sign**: random r with gcd(r, p − 1) = 1:
   - **S₁ = e₁ʳ mod p**
   - **S₂ = (M − d·S₁) × r⁻¹ mod (p − 1)**
3. **Verify**: V₁ = e₁ᴹ mod p, V₂ = e₂^S₁ × S₁^S₂ mod p; accept if V₁ ≡ V₂.
4. **Why signatures of the same message differ** (PYQ): r is random each time, so S₁ and S₂ change; never reuse r (reveals d).`,
      extras: [
        table('Worked numbers (verified)', ['Scheme', 'Inputs', 'Signature', 'Check'], [
          ['RSA (Ex. 13.1)', 'p 823, q 953, e 313, d 160009, M 19070', 'S = 210625', '210625³¹³ mod 784319 = 19070 ✔'],
          ['ElGamal (small)', 'p 11, e₁ 2, d 3 (e₂ 8), r 7, M 5', 'S₁ = 7, S₂ = 2', 'V₁ = V₂ = 10 ✔'],
          ['ElGamal (textbook)', 'p 3119, e₁ 2, d 127, r 307, M 320', 'S₁ = 2083, S₂ = 2105', 'V₁ = V₂ = 3006 ✔'],
        ]),
      ],
      worked: {
        title: 'ElGamal signature: p = 11, e₁ = 2, d = 3, r = 7, M = 5',
        problem: 'Sign and verify.',
        steps: [
          { title: 'Public key', desc: 'e₂ = 2³ = 8 → (2, 8, 11)' },
          { title: 'S₁', desc: '2⁷ = 128 mod 11 = 7' },
          { title: 'r⁻¹ mod 10', desc: '7 × 3 = 21 ≡ 1 → r⁻¹ = 3' },
          { title: 'S₂', desc: '(5 − 3 × 7) × 3 = (−16) × 3 = −48 mod 10 = 2' },
          { title: 'Verify', desc: 'V₁ = 2⁵ = 32 mod 11 = 10; V₂ = 8⁷ × 7² mod 11 = 2 × 5 = 10 → accept' },
        ],
        solution: 'Signature (S₁, S₂) = (7, 2); V₁ = V₂ = 10.',
      },
      pyq: [
        { topic: 'ElGamal & discrete log', asked: [
          ['2026', 'Describe the structure of a digital signature and explain the ElGamal digital signature scheme in detail.'],
          ['2024', 'Write about the ElGamal digital signature scheme.'],
          ['2017', 'Describe the ElGamal scheme of digital signature generation and verification. Why do signatures of the same message signed on different occasions differ?'],
        ] },
        { topic: 'Digital signature: concept, requirements, services', asked: [
          ['2021', 'Explain the RSA algorithm for forming a digital signature with a suitable example.'],
        ] },
      ],
      exam: {
        two: ['Write the RSA signature and verification equations.', 'Sign: S = Mᵈ mod n (or S = h(M)ᵈ mod n). Verify: compute Sᵉ mod n and accept if it equals M (or h(M)).'],
        five: [
          'Explain the ElGamal digital signature scheme.',
          '• Keys (e₁, e₂, p), d\n• S₁, S₂ formulas\n• V₁, V₂ check\n• Small example (7, 2) → 10 = 10\n• Random r → different signatures',
        ],
        ten: [
          'Explain the RSA and ElGamal digital signature schemes with diagrams and examples.',
          '1. RSA: diagram, equations, Example 13.1, digest variant\n2. ElGamal: diagram, equations, worked example\n3. Comparison: deterministic vs randomised, factoring vs DLP, signature size\n4. Reuse-of-r danger\n\nExaminer gives marks for: both diagrams, both examples, the comparison.',
        ],
      },
      traps: [
        { mistake: 'Computing ElGamal S₂ mod p', fix: 'S₂ is mod (p − 1).' },
        { mistake: 'Choosing r with gcd(r, p − 1) ≠ 1', fix: 'r⁻¹ mod (p − 1) must exist.' },
        { mistake: 'Signing with e in RSA', fix: 'Sign with d (private), verify with e.' },
      ],
      card: [
        'RSA sign S = Mᵈ, verify Sᵉ ≡ M; Ex 13.1: 19070 → 210625',
        'ElGamal S₁ = e₁ʳ mod p, S₂ = (M − dS₁)r⁻¹ mod (p−1)',
        'Verify e₁ᴹ ≡ e₂^S₁·S₁^S₂ (mod p)',
        'Small: (11, 2, d 3, r 7, M 5) → (7, 2), V = 10',
        'Random r → same M gives different signatures',
      ],
      quiz: [
        ['RSA signing uses:', ['e', 'd', 'n only', 'p and q only'], 1, 'Private exponent.'],
        ['ElGamal S₂ is computed modulo:', ['p', 'p − 1', 'q', 'n'], 1, 'Exponent arithmetic.'],
        ['ElGamal (11, 2, 3, r = 7, M = 5): S₁ =', ['7', '2', '10', '8'], 0, '2⁷ mod 11.'],
        ['ElGamal signatures of the same message differ because:', ['The key changes', 'A new random r is used each time', 'The hash changes', 'p changes'], 1, 'Randomised.'],
        ['RSA signature verification accepts when:', ['Sᵉ mod n = M', 'Sᵈ = M', 'S = M', 'S·e = 1'], 0, 'M′ ≡ M.'],
      ],
    },
    {
      id: 'cns-m12-4',
      title: 'Digital Signature Standard (DSS / DSA)',
      summary: 'NIST’s signature-only standard: key generation with p, q, e₁, e₂; S₁ and S₂ mod q; verification; a small worked example; and why reusing r is fatal.',
      minutes: 35,
      brief: [
        'DSS = the standard (FIPS 186, 1991; revised 1993, 1996, 2000); DSA = the algorithm; uses SHA',
        'Keys: p (512–1024 bits, multiple of 64), q (160-bit prime dividing p − 1), e₁ = e₀^((p−1)/q) mod p, e₂ = e₁ᵈ mod p',
        'Sign: S₁ = (e₁ʳ mod p) mod q, S₂ = (h(M) + d·S₁)·r⁻¹ mod q',
        'Verify: V = (e₁^(h·S₂⁻¹) · e₂^(S₁·S₂⁻¹) mod p) mod q; accept if V = S₁',
      ],
      diagram: {
        title: 'DSS scheme (Fig. 13.14)',
        mermaid: `flowchart LR
  subgraph SIGN["Alice: private d, new random r"]
    A1["S1 = (e1^r mod p) mod q"]
    A2["S2 = (h(M) + d·S1)·r⁻¹ mod q"]
  end
  SIGN -->|"M, S1, S2"| VER
  subgraph VER["Bob: public (e1, e2, p, q)"]
    B1["V = (e1^(h(M)·S2⁻¹) · e2^(S1·S2⁻¹) mod p) mod q"]
    B2{"S1 = V → accept"}
  end`,
        hook: 'DSS = "ElGamal shrunk into q": everything is reduced mod q, so the signature is two 160-bit numbers. S₁ does not depend on M (can be precomputed).',
      },
      points: `### Facts (slide 84)
- US government standard by **NIST and NSA**, published as **FIPS 186 (1991)**; revised 1993, 1996, 2000 (FIPS 186-2 adds RSA and ECDSA).
- **DSS** is the standard, **DSA** the algorithm; uses **SHA**.
- **Signature only** — unlike RSA, it cannot encrypt or exchange keys.

### Key generation (slide 86)
1. Prime **p**, 512–1024 bits, a multiple of 64.
2. 160-bit prime **q** dividing **p − 1**.
3. Groups ⟨Zₚ*, ×⟩ and ⟨Z_q*, ×⟩.
4. **e₁ = e₀^((p−1)/q) mod p** (e₀ a primitive element; e₁ must not be 1).
5. Private **d**, **e₂ = e₁ᵈ mod p**.
6. Public **(e₁, e₂, p, q)**, private **d**.

### Signing (slide 88)
1. New random **r** (1 ≤ r ≤ q − 1) for every message.
2. **S₁ = (e₁ʳ mod p) mod q** — independent of M.
3. Digest **h(M)**.
4. **S₂ = (h(M) + d·S₁)·r⁻¹ mod q**.
5. Send M, S₁, S₂.

### Verifying
V = (e₁^(h(M)·S₂⁻¹) · e₂^(S₁·S₂⁻¹) mod p) mod q; **accept if S₁ = V**.

### Same r twice (PYQ)
Two signatures with the same r give S₂ − S₂′ = (h − h′)·r⁻¹ → Eve finds r, then **d = (S₂·r − h)·S₁⁻¹ mod q** → total break.

### DSS vs RSA (slide 85)
RSA encrypts the hash with PRa and compares; DSS feeds h(M), random k and keys into a signature function producing (s, r) and verification recomputes r.`,
      worked: {
        title: 'Small DSS example: p = 23, q = 11, e₀ = 3, d = 8, r = 5, h(M) = 6',
        problem: 'q = 11 divides p − 1 = 22.',
        steps: [
          { title: 'e₁', desc: '3^(22/11) = 3² = 9 mod 23 (order 11)' },
          { title: 'e₂', desc: '9⁸ mod 23: 9² = 81 ≡ 12, 9⁴ = 144 ≡ 6, 9⁸ = 36 ≡ 13 → e₂ = 13' },
          { title: 'S₁', desc: '9⁵ = 9⁴ × 9 = 54 ≡ 8 (mod 23); 8 mod 11 = 8' },
          { title: 'S₂', desc: '(6 + 8 × 8) = 70 ≡ 4 (mod 11); r⁻¹ = 5⁻¹ = 9; 4 × 9 = 36 ≡ 3 → S₂ = 3' },
          { title: 'Verify', desc: 'w = 3⁻¹ = 4; u₁ = 6 × 4 = 24 ≡ 2; u₂ = 8 × 4 = 32 ≡ 10; 9² × 13¹⁰ mod 23 = 12 × 16 = 192 ≡ 8; 8 mod 11 = 8 = S₁ ✔' },
        ],
        solution: 'Signature (S₁, S₂) = (8, 3); V = 8 = S₁ → accepted.',
      },
      pyq: [
        { topic: 'DSS / DSA', asked: [
          ['2022', 'Write the DSA of the Digital Signature Standard. What is the implication if the same k is used to sign two different messages?'],
          ['2025', 'With DSS, if the same message is signed on different occasions the signatures differ. Why?'],
          ['2025', 'Apply DSA to show how it protects digital messages; write the steps to create and verify a signature.'],
          ['2021', 'Explain the DSS algorithm with a suitable example.'],
          ['2024', 'Explain digital signature and discuss the signing and verifying process of DSA.'],
        ] },
      ],
      exam: {
        two: ['Why are two DSS signatures of the same message different?', 'Each signature uses a new random r, so S₁ = (e₁ʳ mod p) mod q and S₂ change, even though h(M) is the same.'],
        five: [
          'Write the DSA signing and verifying steps.',
          '• Keys (e₁, e₂, p, q), d\n• S₁, S₂ formulas\n• Verification formula and accept rule\n• Note: S₁ independent of M, arithmetic mod q',
        ],
        ten: [
          'Explain the Digital Signature Standard with key generation, signing, verification and an example.',
          '1. DSS facts (NIST, FIPS 186, SHA, signature only)\n2. Key generation 6 steps\n3. Signing 5 steps, verifying\n4. Diagram (Fig. 13.14)\n5. Worked small example (8, 3) → V = 8\n6. Danger of reusing r\n\nExaminer gives marks for: key generation, both formulas, diagram, example, r-reuse explanation.',
        ],
      },
      traps: [
        { mistake: 'Reducing S₂ mod p', fix: 'S₁ and S₂ are mod q.' },
        { mistake: 'Saying DSA can encrypt', fix: 'DSA is signature-only.' },
        { mistake: 'Reusing r', fix: 'Reveals the private key d.' },
      ],
      card: [
        'DSS: NIST/NSA, FIPS 186 (1991), SHA, signature only',
        'q | p − 1; e₁ = e₀^((p−1)/q); e₂ = e₁ᵈ mod p',
        'S₁ = (e₁ʳ mod p) mod q; S₂ = (h + dS₁)r⁻¹ mod q',
        'V = (e₁^(h·S₂⁻¹)·e₂^(S₁·S₂⁻¹) mod p) mod q = S₁',
        'Example (23, 11, e₁ 9, d 8, r 5, h 6) → (8, 3)',
      ],
      quiz: [
        ['DSS was published as:', ['FIPS 46', 'FIPS 186', 'RFC 2104', 'X.509'], 1, 'FIPS 186, 1991.'],
        ['In DSS, q must:', ['Equal p', 'Divide p − 1', 'Be even', 'Be 1024 bits'], 1, '160-bit prime factor of p − 1.'],
        ['S₁ in DSS depends on:', ['M', 'r only (and public values)', 'd only', 'h(M)'], 1, 'Can be precomputed.'],
        ['DSA can be used for:', ['Encryption', 'Key exchange', 'Digital signatures only', 'Hashing'], 2, 'Signature only.'],
        ['Reusing r in DSA leads to:', ['Nothing', 'Recovery of the private key d', 'Faster signing', 'Longer signatures'], 1, 'Total break.'],
      ],
    },
  ],
  [
    ['A digital signature is verified with the sender’s:', ['Private key', 'Public key', 'Session key', 'Hash'], 1, 'Slide 68.', 'easy'],
    ['"Duplicity" difference means:', ['Digital copies are indistinguishable from the original unless time is included', 'Signatures are copied on paper', 'Two keys are used', 'Signatures are long'], 0, 'Slide 65.', 'medium'],
    ['Digital signatures directly provide all EXCEPT:', ['Authentication', 'Integrity', 'Non-repudiation', 'Confidentiality'], 3, 'Slide 71.', 'easy'],
    ['Non-repudiation is strengthened by:', ['A trusted centre', 'Compression', 'A MAC', 'ECB'], 0, 'Fig. 13.4.', 'easy'],
    ['When signing the digest, security also depends on:', ['The hash algorithm', 'The channel', 'Compression', 'IV'], 0, 'Slide 81.', 'medium'],
    ['RSA signature for M = 19070 in Example 13.1 is:', ['210625', '19070', '160009', '784319'], 0, 'Slide 79.', 'medium'],
    ['ElGamal signature S₁ =', ['e₁ʳ mod p', 'e₂ʳ mod p', 'Mᵈ mod p', '(M − d)r'], 0, 'Slide 83.', 'easy'],
    ['ElGamal verification compares e₁ᴹ with:', ['e₂^S₁ · S₁^S₂ mod p', 'S₁ + S₂', 'Mᵈ', 'e₂ᴹ'], 0, 'V₂.', 'medium'],
    ['In DSS, S₂ =', ['(h(M) + d·S₁)·r⁻¹ mod q', '(M − d·S₁)·r⁻¹ mod (p − 1)', 'Mᵈ mod n', 'e₁ʳ mod p'], 0, 'Slide 88.', 'medium'],
    ['DSS verification accepts when:', ['V = S₂', 'V = S₁', 'V = h(M)', 'V = d'], 1, 'Fig. 13.14.', 'medium'],
    ['DSS small example (p 23, q 11, e₁ 9, d 8, r 5, h 6) gives S₂ =', ['3', '8', '9', '4'], 0, 'Worked.', 'hard'],
    ['In DSS, e₁ = e₀^((p−1)/q) mod p ensures e₁ has order:', ['p', 'q', 'p − 1', '2'], 1, 'Subgroup of order q.', 'hard'],
    ['A direct digital signature’s weakness is:', ['It needs an arbiter', 'The sender can claim the private key was stolen', 'It is too slow', 'It gives confidentiality'], 1, 'Needs timestamps.', 'medium'],
    ['DSS prime p length per the slide:', ['160 bits', '512–1024 bits, multiple of 64', '56 bits', '2048 only'], 1, 'Slide 86.', 'medium'],
    ['Forgery where the attacker can sign any message is:', ['Existential', 'Selective', 'Universal', 'Key-only'], 2, 'Definition.', 'hard'],
    ['Which signature scheme also supports encryption?', ['DSA', 'RSA', 'DSS', 'None'], 1, 'DSA is signature only.', 'easy'],
    ['A cryptosystem uses the receiver’s keys; a digital signature uses:', ['The receiver’s keys', 'The sender’s keys', 'A shared key', 'No keys'], 1, 'Slide 69.', 'easy'],
    ['ElGamal small example (p 11, e₁ 2, d 3, r 7, M 5) signature =', ['(7, 2)', '(2, 7)', '(10, 10)', '(8, 3)'], 0, 'Worked.', 'hard'],
  ]
);
