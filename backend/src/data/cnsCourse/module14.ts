// Module 14 — Diffie–Hellman, Public-Key Distribution, X.509 & PKI (Term 3, slides 14–31). DH numbers verified by script.
import { cnsModule } from './helpers';
import { table } from '../nineBlocks';

export const module14 = cnsModule(
  14,
  'Diffie–Hellman, X.509 & PKI',
  'Symmetric-key agreement without a KDC: Diffie–Hellman with every PYQ numerical, the man-in-the-middle attack and Station-to-Station; then public-key distribution, certification authorities, X.509 certificates, revocation and PKI trust models.',
  [
    {
      id: 'cns-m14-1',
      title: 'Diffie–Hellman Key Agreement',
      summary: 'Two parties create a shared secret over a public channel: R₁ = gˣ, R₂ = gʸ, K = gˣʸ mod p — with every DH numerical from past papers solved.',
      minutes: 35,
      brief: [
        'Public: prime p and primitive root g. Alice picks secret x, Bob picks secret y',
        'R₁ = gˣ mod p (Alice → Bob), R₂ = gʸ mod p (Bob → Alice)',
        'Alice: K = R₂ˣ mod p; Bob: K = R₁ʸ mod p → both get K = gˣʸ mod p',
        'Security: an eavesdropper sees g, p, R₁, R₂ but must solve a discrete log to get x or y',
      ],
      diagram: {
        title: 'Diffie–Hellman (Fig. 15.9)',
        mermaid: `sequenceDiagram
  participant A as Alice (secret x)
  participant B as Bob (secret y)
  Note over A,B: p and g are public
  A->>A: 1. R1 = g^x mod p
  A->>B: 2. R1
  B->>B: 3. R2 = g^y mod p
  B->>A: 4. R2
  A->>A: 5. K = R2^x mod p
  B->>B: 6. K = R1^y mod p
  Note over A,B: Shared K = g^xy mod p`,
        hook: '"Mix your secret into g, swap, mix your secret again." Each side raises what it receives to its own secret.',
      },
      points: `### Steps (slides 15–16)
1. Agree publicly on a large prime **p** and a primitive root **g**.
2. Alice chooses secret **x**, sends **R₁ = gˣ mod p**.
3. Bob chooses secret **y**, sends **R₂ = gʸ mod p**.
4. Alice computes **K = (R₂)ˣ mod p**; Bob computes **K = (R₁)ʸ mod p**.
5. **K = gˣʸ mod p** — the symmetric (shared) key.

### Notes
- DH gives **key agreement only** — it does not encrypt or sign.
- Security: **discrete logarithm** (and the computational DH problem). p should be 2048+ bits.
- Unauthenticated DH is open to **man-in-the-middle** (next lesson).

### Three or more parties (PYQ)
Alice, Bob, Carol with secrets a, b, c:
1. Alice → Bob: gᵃ; Bob → Carol: gᵇ; Carol → Alice: gᶜ.
2. Bob → Carol: (gᵃ)ᵇ = gᵃᵇ; Carol → Alice: gᵇᶜ; Alice → Bob: gᶜᵃ.
3. Each raises the last value to its own secret → **K = gᵃᵇᶜ mod p**.`,
      extras: [
        table('Every DH numerical seen in past papers (verified)', ['p (or q)', 'g', 'x (A)', 'y (B)', 'R₁ = Y_A', 'R₂ = Y_B', 'K'], [
          ['23', '7', '3', '6', '21', '4', '18'],
          ['353', '3', '97', '233', '40', '248', '160'],
          ['71', '7', '5', '12', '51', '4', '30'],
          ['71', '7', '5', '2', '51', '49', '45'],
          ['11', '2', '9', '4', '6', '5', '9'],
          ['11', '2', '9', '3', '6', '8', '7'],
          ['257', '3', '179', '85', '203', '7', '75'],
          ['23', '5', '6', '15', '8', '19', '2'],
          ['7', '3', '2', '5', '2', '5', '4'],
        ]),
      ],
      worked: {
        title: 'Example 15.1: g = 7, p = 23, x = 3, y = 6',
        problem: 'Find R₁, R₂ and K.',
        steps: [
          { title: 'R₁', desc: '7³ = 343 = 14 × 23 + 21 → R₁ = 21' },
          { title: 'R₂', desc: '7² = 49 ≡ 3; 7⁶ = 3³ = 27 ≡ 4 → R₂ = 4' },
          { title: 'Alice', desc: 'K = 4³ = 64 = 2 × 23 + 18 → 18' },
          { title: 'Bob', desc: 'K = 21⁶ mod 23: 21 ≡ −2 → (−2)⁶ = 64 ≡ 18' },
          { title: 'Check', desc: 'g^(xy) = 7¹⁸ mod 23 = 18 (the slide writes "mod 35" — a typo; it is mod 23)' },
        ],
        solution: 'R₁ = 21, R₂ = 4, K = 18. (Also asked: show 7 is a primitive root of 23 — its order is 22 because 7¹¹ ≡ 22 ≠ 1 and 7² ≡ 3 ≠ 1.)',
      },
      pyq: [
        { topic: 'Diffie-Hellman: explain + numerical', asked: [
          ['2021', 'Explain DH. Prime 353, primitive root 3, X_A = 97, X_B = 233: compute the public keys and the common secret key.'],
          ['2020', 'In DH, p = 23 and g = 7; Alice’s and Bob’s private keys are 3 and 6. Find the shared key and show 7 is a primitive root of 23.'],
          ['2025', 'Find Y_A, Y_B and the shared key for q = 257, α = 3, X_A = 179, X_B = 85.'],
          ['2025', 'Users A and B use DH with q = 71, α = 7; private keys 5 and 2. Find Y_A, Y_B and the shared key.'],
          ['2021', 'Demonstrate DH with p = 11, g = 2, X_A = 9, X_B = 4. Write the steps for DH between Alice, Bob and Carol.'],
          ['2023', 'Explain why cracking Diffie–Hellman key exchange is considered hard.'],
        ] },
      ],
      exam: {
        two: ['What is the shared key in Diffie–Hellman?', 'K = g^(xy) mod p, computed by Alice as (gʸ)ˣ and by Bob as (gˣ)ʸ, where x and y are their private values.'],
        five: [
          'DH with q = 353, α = 3, X_A = 97, X_B = 233.',
          '• Y_A = 3⁹⁷ mod 353 = 40\n• Y_B = 3²³³ mod 353 = 248\n• K = 248⁹⁷ mod 353 = 40²³³ mod 353 = 160\n• One line why it is secure',
        ],
        ten: [
          'Explain the Diffie–Hellman key exchange with an example and discuss its security.',
          '1. Purpose: key agreement without a KDC\n2. Sequence diagram with 6 steps\n3. Worked example (7, 23, 3, 6 → 18)\n4. Proof both keys equal\n5. Security (DLP) and the MITM weakness\n6. Multi-party extension\n\nExaminer gives marks for: diagram, numerical with steps, security discussion, MITM.',
        ],
      },
      traps: [
        { mistake: 'Computing K = R₁ × R₂', fix: 'K = R₂ˣ (Alice) = R₁ʸ (Bob), mod p.' },
        { mistake: 'Copying "mod 35" from slide 17', fix: 'All arithmetic is mod p = 23.' },
        { mistake: 'Saying DH encrypts messages', fix: 'It only agrees a key.' },
      ],
      card: [
        'R₁ = gˣ, R₂ = gʸ, K = gˣʸ (mod p)',
        '(7, 23, 3, 6) → 21, 4, 18 · (3, 353, 97, 233) → 40, 248, 160',
        'Security: discrete log; weakness: MITM',
        '3 parties: two rounds → gᵃᵇᶜ',
      ],
      quiz: [
        ['DH with g = 7, p = 23, x = 3: R₁ =', ['21', '4', '18', '7'], 0, '343 mod 23.'],
        ['The shared DH key is:', ['gˣ⁺ʸ', 'gˣʸ mod p', 'R₁ + R₂', 'x·y'], 1, 'Note 15.3.1.'],
        ['DH provides:', ['Encryption', 'Signatures', 'Key agreement', 'Hashing'], 2, 'Only key agreement.'],
        ['q = 71, α = 7, X_A = 5, X_B = 12 → K =', ['30', '51', '4', '45'], 0, 'Verified table.'],
        ['DH security relies on:', ['Factoring', 'Discrete logarithm', 'Collision resistance', 'Birthday paradox'], 1, 'DLP.'],
      ],
    },
    {
      id: 'cns-m14-2',
      title: 'Man-in-the-Middle Attack and Station-to-Station Protocol',
      summary: 'How Eve sits between Alice and Bob in plain Diffie–Hellman, and how Station-to-Station uses certificates and signatures to stop her.',
      minutes: 25,
      brief: [
        'MITM: Eve replaces R₁ and R₂ with her own values → shares one key with Alice and another with Bob',
        'Root cause: DH values are not authenticated',
        'Station-to-Station = DH + digital signatures + certificates',
        'Each side signs (R₁, R₂) and encrypts the signature with the new key',
      ],
      diagram: {
        title: 'Man-in-the-middle on Diffie–Hellman',
        mermaid: `sequenceDiagram
  participant A as Alice (x)
  participant E as Eve (z)
  participant B as Bob (y)
  A->>E: R1 = g^x
  E->>B: R2' = g^z (pretends to be Alice)
  B->>E: R2 = g^y
  E->>A: R1' = g^z (pretends to be Bob)
  Note over A,E: K1 = g^xz
  Note over E,B: K2 = g^zy
  Note over E: Eve decrypts, reads, re-encrypts every message`,
        hook: '"Two keys, one spy." Eve agrees K₁ with Alice and K₂ with Bob; neither notices because nothing proves who sent R.',
      },
      points: `### Man-in-the-middle (PYQ — 15 marks)
1. Alice sends R₁ = gˣ; **Eve intercepts** and sends Bob R = gᶻ.
2. Bob sends R₂ = gʸ; **Eve intercepts** and sends Alice gᶻ.
3. Alice computes **K₁ = gˣᶻ**, Bob computes **K₂ = gᶻʸ**; Eve knows both.
4. Eve decrypts with K₁, reads/changes, re-encrypts with K₂ — invisible to both.

### Station-to-Station (STS) key agreement
Assumes both have **certificates** (public signing keys certified by a CA).
1. Alice → Bob: **R₁ = gˣ mod p**.
2. Bob → Alice: **R₂ = gʸ mod p**, Bob's **certificate**, and **E_K(Sig_Bob(R₁, R₂))** — K = gˣʸ.
3. Alice verifies Bob's signature (certificate), then sends her **certificate** and **E_K(Sig_Alice(R₁, R₂))**.
4. Bob verifies. Both now know who they share K with.
- Eve cannot sign as Bob, so substituting R₂ is detected.

### Other fixes
**Authenticated DH** (sign the public values), fixed public DH values in certificates, or pre-shared secrets.`,
      pyq: [
        { topic: 'Diffie-Hellman: man-in-the-middle', asked: [
          ['2017', 'Describe how the Diffie–Hellman algorithm is vulnerable to the man-in-the-middle attack. Determine the shared key for prime 71, primitive root 7, private keys 5 and 12.'],
        ] },
        { topic: 'Diffie-Hellman: explain + numerical', asked: [
          ['2017', 'What is an authenticated Diffie–Hellman key agreement?'],
          ['2023', '"With a quantum computer, a message encrypted with Diffie–Hellman can be cracked." Explain.'],
        ] },
      ],
      exam: {
        two: ['Why is Diffie–Hellman open to man-in-the-middle?', 'The exchanged values gˣ and gʸ are not authenticated, so an attacker can replace them with his own and set up separate keys with each party.'],
        five: [
          'Explain the man-in-the-middle attack on Diffie–Hellman.',
          '• Sequence diagram with Eve\n• K₁ = gˣᶻ, K₂ = gᶻʸ\n• Eve relays and reads\n• Fix: STS / signatures / certificates',
        ],
        ten: [
          'Explain the MITM attack on DH and the Station-to-Station protocol that prevents it.',
          '1. DH recap\n2. MITM diagram and keys\n3. STS diagram: R₁, R₂ + cert + E_K(sig), cert + E_K(sig)\n4. Why Eve fails (cannot forge signatures)\n5. Requirement: CA-issued certificates\n\nExaminer gives marks for: both diagrams, the two keys Eve gets, the role of signatures/certificates.',
        ],
      },
      traps: [
        { mistake: 'Saying a bigger p prevents MITM', fix: 'MITM is about authentication, not key size.' },
        { mistake: 'Leaving certificates out of STS', fix: 'Certificates bind the signing public keys to identities.' },
      ],
      card: [
        'MITM: Eve shares K₁ = gˣᶻ with Alice and K₂ = gᶻʸ with Bob',
        'Cause: unauthenticated R values',
        'STS: R₁ → R₂ + cert_B + E_K(Sig_B(R₁,R₂)) → cert_A + E_K(Sig_A(R₁,R₂))',
        'Fix = signatures + certificates (authenticated DH)',
      ],
      quiz: [
        ['In the MITM attack, how many keys does Eve end up knowing?', ['0', '1', '2', '3'], 2, 'One with each side.'],
        ['STS adds to DH:', ['Larger primes', 'Digital signatures and certificates', 'Hashing only', 'A KDC'], 1, 'Authentication.'],
        ['In STS, the signature is computed over:', ['R₁ and R₂', 'The password', 'The key K', 'The certificate'], 0, 'Binds the exchange.'],
        ['MITM works against plain DH because:', ['The prime is small', 'Public values are not authenticated', 'It uses AES', 'Keys are reused'], 1, 'Root cause.'],
        ['Authenticated DH means:', ['DH with a password', 'DH whose public values are signed/certified', 'DH with three parties', 'DH over ECC'], 1, 'Definition.'],
      ],
    },
    {
      id: 'cns-m14-3',
      title: 'Public-Key Distribution and X.509 Certificates',
      summary: 'Public announcement, trusted centre, controlled trusted centre and certification authority; the X.509 certificate format, renewal, revocation reasons, CRL and delta CRL.',
      minutes: 35,
      brief: [
        'Four ways: public announcement, trusted centre (directory), controlled trusted centre, certification authority',
        'CA binds an identity to a public key in a certificate signed with the CA’s private key',
        'X.509 fields: version, serial, signature algorithm ID, issuer, validity, subject, subject public key, (optional) issuer/subject unique IDs, extensions, signature',
        'Revocation: user key compromised, CA no longer certifies the user, CA key compromised → CRL; delta CRL lists only changes',
      ],
      diagram: {
        title: 'Certification authority (Fig. 15.16)',
        mermaid: `flowchart LR
  B["Bob"] -->|"1. Applying: public key + identity proof"| CA["CA"]
  CA -->|"2. Recording"| DIR["Directory"]
  CA -->|"3. Issuing: certificate signed with CA's private key"| CERT["Bob's certificate"]
  CERT --> PUB["Distributed to the public"]
  PUB --> V["Anyone verifies with CA's public key"]`,
        hook: '"Apply, record, issue, distribute." A certificate is just Bob’s public key + identity, signed by someone everyone trusts.',
      },
      points: `### Distribution methods (slides 18–22)
1. **Public announcement** — post the key (website, e-mail). Problem: **forgery** — anyone can announce a key in Bob's name.
2. **Trusted centre** — a public directory of (name, key) maintained by a trusted party. Problem: the directory can be tampered with or impersonated.
3. **Controlled trusted centre** — Alice requests Bob's key with a timestamp T; the centre replies with the key, T and **Sig_center(T)**. Problem: the centre is a **bottleneck** and must be online.
4. **Certification authority** — issues **certificates** once; anyone can verify offline with the CA's public key. Scales best.

### X.509 certificate format (Fig. 15.17)
| Field | Meaning |
|---|---|
| Version | v1, v2 or v3 |
| Serial number | unique per CA |
| Signature algorithm ID | e.g. SHA-256 with RSA |
| Issuer name | the CA (X.500 name) |
| Validity period | not before / not after |
| Subject name | owner of the key |
| Subject public key | algorithm + key |
| Issuer unique ID (optional, v2) | |
| Subject unique ID (optional, v2) | |
| Extensions (optional, v3) | key usage, alternative names … |
| Signature | CA’s signature over the hash of all fields above |

### Renewal and revocation (slides 24–26)
- **Renewal**: the CA issues a new certificate before the old one expires.
- **Revocation reasons**: (1) user's **private key compromised**, (2) CA **no longer willing to certify** the user (e.g. left the organisation), (3) **CA's private key compromised**.
- **CRL** fields: signature algorithm ID, issuer name, **this update date, next update date**, list of **revoked certificates** (serial + revocation date), signature.
- **Delta CRL**: only the **changes since the last CRL** → smaller, more efficient.`,
      pyq: [
        { topic: 'X.509 certificates / revocation', asked: [
          ['2024', 'Discuss X.509 certificates in detail and their role in cryptography.'],
          ['2024', 'Give the format of an X.509 certificate. How are user certificates obtained?'],
          ['2024', 'Mention the reasons for which a certificate can be revoked in X.509.'],
          ['2025', 'What is a digital certificate? What is a chain of certificates? How is an X.509 certificate revoked?'],
          ['2021', 'Describe the elements of an X.509 certificate.'],
          ['2024', 'State the importance of the certificate authority in X.509.'],
        ] },
        { topic: 'Key distribution / KDC / Needham-Schroeder', asked: [
          ['2024', 'List the methods to distribute public keys.'],
          ['2025', 'What is public key distribution?'],
        ] },
      ],
      exam: {
        two: ['Give the reasons for revoking an X.509 certificate.', '(1) The user’s private key is compromised, (2) the CA is no longer willing to certify the user, (3) the CA’s own private key is compromised.'],
        five: [
          'Explain the X.509 certificate format.',
          '• Labelled field diagram (11 fields, optional ones marked)\n• Signature = CA signs the hash of the fields\n• Version differences (v2 unique IDs, v3 extensions)',
        ],
        ten: [
          'Explain public-key distribution methods and X.509 certificates, including renewal and revocation.',
          '1. Four methods with one problem each\n2. CA diagram (apply, record, issue, distribute)\n3. X.509 format with signing process\n4. Renewal, revocation reasons\n5. CRL format and delta CRL\n\nExaminer gives marks for: all four methods, the certificate diagram, revocation reasons, CRL/delta CRL.',
        ],
      },
      traps: [
        { mistake: 'Saying the certificate is signed with Bob’s private key', fix: 'It is signed with the CA’s private key.' },
        { mistake: 'Listing "expired" as a revocation reason', fix: 'Expiry is normal end of validity; revocation is early withdrawal.' },
      ],
      card: [
        'Public announcement → trusted centre → controlled trusted centre → CA',
        'X.509: version, serial, sig alg, issuer, validity, subject, subject PK, [IDs, extensions], signature',
        'Revoke: user key compromised, CA stops certifying, CA key compromised',
        'CRL: this/next update, revoked list; delta CRL = changes only',
      ],
      quiz: [
        ['An X.509 certificate is signed by:', ['The subject', 'The CA', 'The browser', 'The ISP'], 1, 'Issuer = CA.'],
        ['The weakness of public announcement is:', ['Speed', 'Forgery of announced keys', 'Too many keys', 'Encryption'], 1, 'No authentication.'],
        ['Which field is optional in X.509?', ['Serial number', 'Validity', 'Extensions', 'Subject public key'], 2, 'v3 extensions.'],
        ['A delta CRL contains:', ['All certificates', 'Only changes since the last CRL', 'Only expired certificates', 'Private keys'], 1, 'Efficiency.'],
        ['The controlled trusted centre’s weakness is:', ['It must be online for every request (bottleneck)', 'No signature', 'No directory', 'Uses DES'], 0, 'Scalability.'],
      ],
    },
    {
      id: 'cns-m14-4',
      title: 'Public-Key Infrastructure (PKI) and Trust Models',
      summary: 'PKI duties, the hierarchical trust model with X<<Y>> notation, verifying a certificate chain up to a self-signed root, and other trust models.',
      minutes: 25,
      brief: [
        'PKI = model for creating, distributing and revoking certificates based on X.509 (PKIX)',
        'Duties: certificates’ issuing, renewal, revocation · keys’ storage and update · services to other protocols · access control',
        'Hierarchical model: root CA → CA1, CA2, CA3 → users; X<<Y>> = certificate issued by X for Y',
        'Chain verification: check each signature with the issuer’s public key up to the self-signed root',
      ],
      diagram: {
        title: 'PKI hierarchical model (Fig. 15.20)',
        mermaid: `flowchart TB
  CA["Root CA"] --> CA1["CA1"]
  CA --> CA2["CA2"]
  CA --> CA3["CA3"]
  CA1 --> U1["User1"]
  CA1 --> U2["User2"]
  CA1 --> U3["User3"]
  CA2 --> U4["User4"]
  CA2 --> U5["User5"]
  CA3 --> U6["User6"]
  CA3 --> U7["User7"]
  CA3 --> U8["User8"]`,
        hook: '"Follow the arrows up to the root." User1 trusts User6 by checking CA3<<User6>>, then CA<<CA3>>, then the root it already trusts.',
      },
      points: `### PKI duties (slides 27–28)
1. **Certificates' issuing, renewal and revocation** (X.509 duties).
2. **Keys' storage and update** — safe storage of members' private keys; update on demand.
3. **Providing services to other protocols** — IPSec, TLS, S/MIME rely on PKI.
4. **Providing access control** — different access levels to the PKI database.

### Trust model (slides 29–31)
- One CA cannot serve everyone → many CAs; the **trust model** defines how a user verifies a certificate from another CA.
- **Hierarchical model**: root CA signs certificates for CA1, CA2, CA3; each signs for its users.
- Notation **X<<Y>>** = certificate issued by authority X for entity Y.
- **User1 verifies User6**: get CA<<CA3>> (verify with root's public key, which User1 trusts) → get CA3<<User6>> (verify with CA3's key) → User6's public key is genuine.

### Certificate chain (slide 31)
Owner certificate (signed by issuing CA) → issuing CA certificate (signed by root) → **root certificate (self-signed)**, trusted because it is pre-installed (e.g. in browsers).

### Other trust models (for 10 marks)
- **Mesh** — CAs cross-certify each other.
- **Web of trust** — PGP: users sign each other's keys (Module 17).
- **Browser model** — many pre-installed roots.`,
      pyq: [
        { topic: 'PKI', asked: [
          ['2021', 'What are the specific components of the Public Key Infrastructure (PKI)?'],
          ['2020', 'Explain the PKI management model and its operations with a diagram.'],
          ['2026', 'What is PKI? Explain the X.509 certificate structure.'],
        ] },
        { topic: 'X.509 certificates / revocation', asked: [
          ['2025', 'What is a chain of certificates?'],
        ] },
      ],
      exam: {
        two: ['What does X<<Y>> mean in PKI?', 'The certificate issued by authority X for entity Y, i.e. Y’s public key signed by X.'],
        five: [
          'List and explain the duties of a PKI.',
          '• Four duties from Fig. 15.19 with one example each\n• PKIX is based on X.509',
        ],
        ten: [
          'Explain PKI and the hierarchical trust model with certificate-chain verification.',
          '1. Definition and duties\n2. Hierarchical diagram\n3. X<<Y>> notation and the User1 → User6 verification chain\n4. Certificate chain diagram up to the self-signed root\n5. Other trust models\n\nExaminer gives marks for: duties, diagram, a correct verification chain.',
        ],
      },
      traps: [
        { mistake: 'Verifying a certificate with the subject’s own public key', fix: 'Use the issuer’s public key; climb to the root.' },
        { mistake: 'Thinking the root certificate is signed by another CA', fix: 'The root is self-signed and trusted by pre-installation.' },
      ],
      card: [
        'PKI duties: certificates (issue/renew/revoke), key storage/update, services to protocols, access control',
        'Hierarchy: root → CAs → users; X<<Y>> = X signs Y’s cert',
        'Chain: user cert → issuing CA cert → self-signed root',
        'Other models: mesh, web of trust (PGP), browser roots',
      ],
      quiz: [
        ['X<<Y>> means:', ['Y’s certificate for X', 'X’s certificate for Y (issued by X)', 'Y trusts X', 'X revoked Y'], 1, 'Slide 30.'],
        ['The root CA certificate is:', ['Signed by CA1', 'Self-signed', 'Unsigned', 'Signed by the user'], 1, 'Trusted anchor.'],
        ['Which is a PKI duty?', ['Routing packets', 'Certificates’ issuing, renewal and revocation', 'Compressing e-mail', 'Running firewalls'], 1, 'Fig. 15.19.'],
        ['To verify User6’s certificate, User1 first needs:', ['User6’s private key', 'CA<<CA3>> verified with the root key', 'A password', 'A delta CRL only'], 1, 'Chain upward.'],
        ['PGP uses which trust model?', ['Hierarchical', 'Web of trust', 'Single CA', 'None'], 1, 'Users sign each other.'],
      ],
    },
  ],
  [
    ['DH with p = 23, g = 7, y = 6: R₂ =', ['4', '21', '18', '6'], 0, '7⁶ mod 23.', 'medium'],
    ['DH q = 353, α = 3, X_A = 97: Y_A =', ['40', '248', '160', '97'], 0, 'Verified.', 'hard'],
    ['DH shared key for q = 353, X_A = 97, X_B = 233:', ['160', '40', '248', '353'], 0, 'Verified.', 'hard'],
    ['The DH slide typo is:', ['g = 7', 'mod 35 instead of mod 23', 'x = 3', 'K = 18'], 1, 'Trap.', 'medium'],
    ['MITM on DH succeeds because:', ['DH values are not authenticated', 'p is prime', 'g is primitive', 'K is large'], 0, 'Authentication missing.', 'easy'],
    ['STS protocol uses:', ['Only DH', 'DH + certificates + signatures', 'Kerberos', 'RC4'], 1, 'Authenticated DH.', 'easy'],
    ['Three-party DH final key is:', ['gᵃ⁺ᵇ⁺ᶜ', 'gᵃᵇᶜ mod p', 'gᵃ·gᵇ·gᶜ', 'abc'], 1, 'Two rounds.', 'medium'],
    ['Which public-key distribution method scales best?', ['Public announcement', 'Trusted centre', 'Controlled trusted centre', 'Certification authority'], 3, 'Offline verification.', 'easy'],
    ['In the controlled trusted centre, the reply includes:', ['Bob’s private key', 'Bob’s public key, T and Sig_center(T)', 'Only T', 'A CRL'], 1, 'Fig. 15.15.', 'medium'],
    ['X.509 extensions were added in version:', ['1', '2', '3', '4'], 2, 'v3.', 'medium'],
    ['Which is NOT an X.509 revocation reason on the slides?', ['User key compromised', 'CA no longer certifies the user', 'CA key compromised', 'Certificate printed'], 3, 'Slide 25.', 'easy'],
    ['A CRL includes:', ['This update and next update dates', 'Private keys', 'Passwords', 'Session keys'], 0, 'Fig. 15.17 (CRL).', 'medium'],
    ['Delta CRL purpose:', ['More secure keys', 'Efficient revocation with only changes since the last CRL', 'Longer validity', 'Hashing'], 1, 'Slide 26.', 'easy'],
    ['PKI provides services to:', ['IPSec and TLS', 'Only e-mail', 'Only Kerberos', 'Firewalls only'], 0, 'Slide 28.', 'easy'],
    ['In a certificate chain the last certificate is:', ['The user’s', 'The self-signed root', 'The CRL', 'The delta CRL'], 1, 'Trust anchor.', 'easy'],
    ['DH with p = 11, g = 2, x = 9, y = 4 gives K =', ['9', '6', '5', '7'], 0, 'Verified.', 'hard'],
    ['Station-to-Station protects against:', ['Replay of passwords', 'Man-in-the-middle', 'Brute force on AES', 'Viruses'], 1, 'Signed exchange.', 'easy'],
    ['Certificate renewal means:', ['Revoking early', 'Issuing a new certificate before the old one expires', 'Changing the CA', 'Deleting the CRL'], 1, 'Slide 24.', 'easy'],
  ]
);
