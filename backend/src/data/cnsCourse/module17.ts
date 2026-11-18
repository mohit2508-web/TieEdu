// Module 17 — E-mail Security: PGP and S/MIME (Term 3, slides 58–87). Radix-64 values verified by script.
import { cnsModule } from './helpers';
import { table } from '../nineBlocks';

export const module17 = cnsModule(
  17,
  'E-mail Security: PGP & S/MIME',
  'PGP services and the authentication/confidentiality flows, why PGP compresses after signing and before encryption, Radix-64 with the corrected slide example, PGP message format, key rings and trust, then MIME and S/MIME.',
  [
    {
      id: 'cns-m17-1',
      title: 'PGP: Services, Authentication and Confidentiality',
      summary: 'Pretty Good Privacy: the five services and their algorithms, how a message is signed, how it is encrypted with a one-time session key, and how both are combined.',
      minutes: 35,
      brief: [
        'PGP (Phil Zimmermann): confidentiality and authentication for e-mail and file storage',
        'Services: digital signature (DSS/RSA + SHA), message encryption (CAST-128/IDEA/3DES + RSA/ElGamal), compression (ZIP), e-mail compatibility (Radix-64), segmentation',
        'Authentication: H(M) signed with sender’s private key; confidentiality: M encrypted with a one-time session key, session key encrypted with receiver’s public key',
        'Both: sign → compress → encrypt → (radix-64)',
      ],
      diagram: {
        title: 'PGP confidentiality and authentication (Fig. 19.1 c)',
        mermaid: `flowchart LR
  M["M"] --> H["H (SHA-1)"] --> EP1["Sign: E(PRa, H)"]
  EP1 --> CAT["Signature ‖ M"]
  M --> CAT
  CAT --> Z["Z (ZIP)"]
  Z --> EC["EC: encrypt with session key Ks"]
  KS["Ks (one-time)"] --> EC
  KS --> EP2["E(PUb, Ks)"]
  EC --> OUT["E(PUb, Ks) ‖ E(Ks, Z(sig ‖ M))"]
  EP2 --> OUT`,
        hook: '"Sign with mine, zip it, lock with a one-time key, lock that key with yours." Sender’s private key → signature; receiver’s public key → session key.',
      },
      points: `### Why PGP succeeded (slide 58)
Best available algorithms as building blocks · general-purpose, OS-independent, a few easy commands · free source code · low-cost commercial version.

### Services (slide 59)
| Function | Algorithms | Description |
|---|---|---|
| Digital signature | DSS/SHA or RSA/SHA | SHA-1 hash, encrypted with sender’s private key |
| Message encryption | CAST or IDEA or 3DES, with DH (ElGamal) or RSA | One-time session key encrypts message; session key encrypted with receiver’s public key |
| Compression | ZIP | Saves space for transmission and storage |
| E-mail compatibility | Radix-64 | Binary → printable ASCII |
| (Segmentation) | — | Split long messages to fit mail size limits |

### Authentication only (slide 60)
1. Sender creates M, computes **H(M)** (SHA-1).
2. Encrypts H(M) with **her private key** (RSA) → signature, prepends it to M.
3. Receiver decrypts the signature with the sender’s **public key** and compares with its own H(M).
- RSA strength → only the private-key holder could sign; SHA-1 strength → nobody else can make a matching message.

### Confidentiality only (slide 61)
1. Generate a random **128-bit session key Ks** (used **only once**).
2. Encrypt the (compressed) message with **CAST-128** (or IDEA/3DES) in **64-bit CFB** mode.
3. Encrypt Ks with the **receiver’s public key** (RSA or ElGamal) and prepend it.
4. Receiver recovers Ks with her private key, then decrypts the message.

### Both (slide 62)
Sign the plaintext first → encrypt (message + signature) with Ks → encrypt Ks with the receiver's public key.`,
      pyq: [
        { topic: 'PGP', asked: [
          ['2023', 'Explain the operational description of PGP and its cryptographic functions with block diagrams.'],
          ['2024', 'How does PGP provide authentication and confidentiality for e-mail and file transfer? Draw the block diagram.'],
          ['2024', 'List any four services provided by Pretty Good Privacy.'],
          ['2022', 'Explain the sequence of steps in message generation and reception in PGP with block diagrams.'],
          ['2021', 'List the services supported by PGP and explain how PGP supports them.'],
          ['2024', 'Develop a step-by-step overview of transmitting a PGP-encrypted message, including key generation, encryption and digital signatures.'],
        ] },
      ],
      exam: {
        two: ['List the five principal services of PGP.', 'Authentication (digital signature), confidentiality (message encryption), compression, e-mail compatibility (Radix-64) and segmentation.'],
        five: [
          'How does PGP provide confidentiality?',
          '• One-time 128-bit session key\n• CAST-128/IDEA/3DES in CFB\n• Session key encrypted with receiver’s public key (RSA/ElGamal)\n• Diagram (Fig. 19.1 b)\n• Why hybrid: speed + key distribution',
        ],
        ten: [
          'Explain PGP cryptographic functions with block diagrams.',
          '1. Services table\n2. Authentication-only diagram and steps\n3. Confidentiality-only diagram and steps\n4. Combined diagram with order sign → compress → encrypt → radix-64\n5. Receiver side reversed\n\nExaminer gives marks for: three diagrams with correct keys, the order of operations, algorithms named.',
        ],
      },
      traps: [
        { mistake: 'Encrypting the session key with the sender’s public key', fix: 'The receiver’s public key — only the receiver can recover Ks.' },
        { mistake: 'Reusing the PGP session key', fix: 'Each session key is a one-time key bound to one message.' },
      ],
      card: [
        'PGP services: signature, encryption, compression, Radix-64, segmentation',
        'Sign: E(PRa, SHA-1(M)) · encrypt: E(Ks, M) + E(PUb, Ks)',
        'Ks = one-time 128-bit key; CAST-128/IDEA/3DES, 64-bit CFB',
        'Both: sign → compress → encrypt → radix-64',
      ],
      quiz: [
        ['PGP encrypts the session key with:', ['Sender’s private key', 'Receiver’s public key', 'Sender’s public key', 'No key'], 1, 'Only receiver opens it.'],
        ['The PGP session key is used:', ['For all messages', 'Only once', 'For one day', 'Only for signatures'], 1, 'Slide 61.'],
        ['PGP signs the hash using:', ['Receiver’s public key', 'Sender’s private key', 'Session key', 'ZIP'], 1, 'Slide 60.'],
        ['Which algorithm does PGP use for compression?', ['RC4', 'ZIP', 'MD5', 'Radix-64'], 1, 'Slide 59.'],
        ['PGP symmetric encryption uses which mode?', ['ECB', '64-bit CFB', 'CTR', 'OFB'], 1, 'Slide 61.'],
      ],
    },
    {
      id: 'cns-m17-2',
      title: 'PGP Compression, Radix-64 and Message Format',
      summary: 'Why compression sits after the signature and before encryption, Radix-64 encoding done bit by bit (with the slide’s error corrected), and the layout of a PGP message.',
      minutes: 35,
      brief: [
        'Sign BEFORE compressing (verify later without re-compressing); compress BEFORE encrypting (less redundancy, stronger, smaller)',
        'Radix-64: 3 bytes (24 bits) → four 6-bit groups → 4 printable characters (+33% size), "=" padding, CRC appended',
        'Slide "new" example: 10010001 10011010 10001000 → 36, 25, 42, 8 → k Z q I (slide wrongly shows 38 → m)',
        'Message = session key component + signature component + message component',
      ],
      diagram: {
        title: 'Radix-64: 24 bits → 4 characters',
        mermaid: `flowchart TB
  B["3 bytes = 24 bits<br/>10010001 10011010 10001000"] --> G["Four 6-bit groups<br/>100100 · 011001 · 101010 · 001000"]
  G --> N["Values: 36 · 25 · 42 · 8"]
  N --> C["Characters: k · Z · q · I"]`,
        hook: '"3 in, 4 out." Every 3 bytes become 4 characters, so the message grows by one third (33%).',
      },
      points: `### Compression placement (slide 64)
1. PGP compresses **after signing** and **before encrypting**.
2. **Sign first** → you can store the **uncompressed** message with its signature and verify it later without depending on a particular ZIP version.
3. **Encrypt after compressing** → compressed data has **less redundancy**, making cryptanalysis harder, and there is less to encrypt.

### Radix-64 (slides 65–70)
1. Split the binary stream into **24-bit blocks** (3 bytes).
2. Split each block into **four 6-bit groups**.
3. Each group is a value **0–63**.
4. Map it with the table: 0–25 → A–Z, 26–51 → a–z, 52–61 → 0–9, 62 → +, 63 → /, **pad → =**.
5. Expansion: 3 bytes → 4 characters → **+33%**. A **CRC** is appended to detect transmission errors.

### PGP message format (slide 71)
| Component | Fields | Protected by |
|---|---|---|
| Session key component | Key ID of recipient's public key, session key Ks | E(KUb) |
| Signature | Timestamp, key ID of sender's public key, **leading two octets of the digest**, message digest | Digest under E(KRa) |
| Message | Filename, timestamp, data | — |
- Signature + message → **ZIP** → **E(Ks)**; whole thing → **Radix-64**.
- The two leading digest octets let the receiver check that the right public key is being used before full verification.`,
      extras: [
        table('Radix-64 table (memorise the four ranges)', ['Values', 'Characters'], [
          ['0 – 25', 'A – Z'],
          ['26 – 51', 'a – z'],
          ['52 – 61', '0 – 9'],
          ['62, 63', '+ , /'],
          ['pad', '='],
        ]),
      ],
      worked: {
        title: 'Slide example: radix-64 of the encrypted bytes for "new"',
        problem: 'Encrypted bytes: 10010001 10011010 10001000.',
        steps: [
          { title: 'Join into 24 bits', desc: '100100011001101010001000' },
          { title: 'Cut into 6-bit groups', desc: '100100 | 011001 | 101010 | 001000' },
          { title: 'Values', desc: '36 | 25 | 42 | 8' },
          { title: 'Characters', desc: '36 → k (26 = a … 36 = k) · 25 → Z · 42 → q · 8 → I' },
          { title: 'Slide error', desc: 'The slide shows the third group as 38 → "m". 101010 = 32 + 8 + 2 = 42 → "q".' },
        ],
        solution: 'Radix-64 output: kZqI. (Unencrypted ASCII "new" = 01101110 01100101 01110111 would encode as bmV3.)',
      },
      pyq: [
        { topic: 'PGP', asked: [
          ['2022', 'Why is compression done before encryption in PGP?'],
          ['2017', 'Explain why PGP generates a signature before applying compression.'],
          ['2025', 'Explain the PGP message generation process. Why is the signature generated before compression while encryption is applied after compression?'],
        ] },
        { topic: 'Radix-64', asked: [
          ['2021', 'Explain the process of Radix-64 conversion.'],
        ] },
      ],
      exam: {
        two: ['Why does PGP sign before compressing?', 'So the signature covers the uncompressed message, which can be stored and verified later without re-compressing it (different ZIP versions could give different compressed output).'],
        five: [
          'Explain Radix-64 conversion with an example.',
          '• Purpose: e-mail systems accept ASCII only\n• 24 bits → four 6-bit values → characters\n• Table ranges\n• Worked example → kZqI\n• 33% expansion, = padding, CRC',
        ],
        ten: [
          'Explain the PGP message format and the order of operations.',
          '1. Format diagram: session key, signature, message components\n2. Fields in each, which key protects them\n3. Order: sign → ZIP → encrypt → radix-64 and the reasons\n4. Radix-64 example\n\nExaminer gives marks for: format diagram, field list, both "why" answers.',
        ],
      },
      traps: [
        { mistake: 'Copying "38 → m" from the slide', fix: '101010 is 42, which maps to "q": the answer is kZqI.' },
        { mistake: 'Saying Radix-64 is encryption', fix: 'It is only an encoding for e-mail compatibility.' },
        { mistake: 'Saying compression is done after encryption', fix: 'Encrypted data does not compress; compress first.' },
      ],
      card: [
        'Sign → compress → encrypt → radix-64',
        'Radix-64: 24 bits → 4 × 6 bits → chars; A–Z 0–25, a–z 26–51, 0–9 52–61, + 62, / 63, = pad',
        '+33% size, CRC added',
        '"new" encrypted → 36 25 42 8 → kZqI (slide error: m)',
        'Format: session key (E_KUb) · signature (E_KRa) · message; ZIP + E_Ks over sig + msg',
      ],
      quiz: [
        ['Radix-64 maps 3 bytes to:', ['2 characters', '3 characters', '4 characters', '6 characters'], 2, '24 bits → 4 × 6.'],
        ['The 6-bit value 42 encodes to:', ['m', 'q', 'k', 'Z'], 1, '26 = a, so 42 = q.'],
        ['Radix-64 increases message size by about:', ['10%', '33%', '50%', '100%'], 1, '4/3.'],
        ['PGP compresses:', ['Before signing', 'After signing and before encrypting', 'After encrypting', 'Never'], 1, 'Slide 64.'],
        ['The padding character in Radix-64 is:', ['+', '/', '=', '#'], 2, 'Table.'],
      ],
    },
    {
      id: 'cns-m17-3',
      title: 'PGP Key Rings, Certificates and Trust',
      summary: 'Key IDs, private and public key rings, PGP’s web of trust vs X.509’s hierarchy, introducer trust, certificate trust and key legitimacy — with the Example 16.2 table traced.',
      minutes: 35,
      brief: [
        'Key ID = least significant 64 bits of the public key (KU mod 2⁶⁴)',
        'Private key ring: timestamp, key ID, public key, private key encrypted with a hash of the passphrase, user ID',
        'Public key ring adds owner (introducer) trust, signatures and their trust, key legitimacy',
        'X.509: single path from one trusted root; PGP: anyone signs anyone, many paths (web of trust)',
      ],
      diagram: {
        title: 'Trust in PGP: introducer → certificate → legitimacy',
        mermaid: `flowchart LR
  IT["Introducer trust<br/>F / P / N — how much I trust X to vouch"] --> CT["Certificate trust<br/>= trust of the introducer who signed"]
  CT --> KL["Key legitimacy<br/>F if ≥1 fully trusted cert<br/>or enough partial certs"]`,
        hook: '"Trust the person, then trust their signature, then trust the key." One full (F) voucher — or two partial (P) vouchers — makes a key legitimate.',
      },
      points: `### Key identifiers
- A user can have many key pairs → each is identified by a **key ID = KU mod 2⁶⁴** (least significant 64 bits).
- Duplicate key IDs are very unlikely (birthday bound ≈ N²/2⁶⁵ for N keys).

### Private key ring (slides 72, 76–77)
**Timestamp · Key ID · Public key · Encrypted private key · User ID.**
- Private key is stored as **E(H(passphrase), KR)** — the passphrase hash (SHA-1) is the key for CAST-128/IDEA.
- Example 16.1: Alice has two user IDs (alice@anet.net, alice@some.com) → two rows.

### Public key ring (slides 72, 78)
**Timestamp · Key ID · Public key · Owner (producer/introducer) trust · User ID · Certificate(s) · Certificate trust(s) · Key legitimacy.**

### PGP certificates vs X.509 (slides 73–74)
- **X.509**: hierarchical; **a single path** from the fully trusted authority to any certificate.
- **PGP**: no CA needed; **anyone in the ring can sign** a certificate for anyone; **multiple paths** from fully or partially trusted introducers.

### Trust and legitimacy (slide 75)
1. **Introducer trust** — how much the user trusts a person to vouch for others: **Full, Partial, None**.
2. **Certificate trust** — normally equal to the trust in the introducer who signed it.
3. **Key legitimacy** — computed from the certificate trusts: **F** if at least one fully trusted certificate (or, typically, two partially trusted ones), otherwise **P** or **N**.`,
      extras: [
        table('Example 16.2 — Alice’s public key ring after all steps', ['User', 'Prod. trust', 'Certificate(s)', 'Cert. trust', 'Key legit.', 'Why'], [
          ['Alice', 'F', '—', '—', 'F', 'Her own key'],
          ['Bob', 'F', '—', '—', 'F', 'Received in person'],
          ['Ted', 'F', 'Bob’s', 'F', 'F', 'Bob (fully trusted) vouched'],
          ['Anne', 'P', 'Bob’s', 'F', 'F', 'Bob vouched; Alice trusts Anne only partially as an introducer'],
          ['John (first)', 'N', 'Anne’s', 'P', 'P', 'Only one partial certificate'],
          ['John (after Ted)', 'N', 'Anne’s, Ted’s', 'P, F', 'F', 'Ted’s fully trusted certificate added'],
        ]),
      ],
      pyq: [
        { topic: 'PGP', asked: [
          ['2018', 'In PGP, what is the probability that a user with N public keys will have at least one duplicate key ID?'],
          ['2025', 'Categorize the key services offered by PGP and illustrate each with examples.'],
          ['2025', 'Why is PGP open source? Explain the services provided in PGP.'],
        ] },
      ],
      exam: {
        two: ['What is a PGP key ID?', 'The least significant 64 bits of a public key (KU mod 2⁶⁴), used to identify which of a user’s keys was used, instead of sending the whole key.'],
        five: [
          'Explain the PGP private and public key rings.',
          '• Private ring fields; private key encrypted with H(passphrase)\n• Public ring fields with trust columns\n• Key ID role\n• Example 16.1 rows',
        ],
        ten: [
          'Explain trust and key legitimacy in PGP with an example, and compare PGP certificates with X.509.',
          '1. Web of trust vs hierarchy (single vs multiple paths)\n2. Introducer trust, certificate trust, key legitimacy\n3. Example 16.2 table traced step by step\n4. Key rings\n\nExaminer gives marks for: the three trust terms, the table, the comparison.',
        ],
      },
      traps: [
        { mistake: 'Storing the PGP private key in clear', fix: 'It is stored encrypted with a key derived from the passphrase hash.' },
        { mistake: 'Saying PGP needs a CA', fix: 'Anyone in the ring can sign; trust is built by introducers.' },
      ],
      card: [
        'Key ID = KU mod 2⁶⁴',
        'Private ring: timestamp, key ID, PK, E(H(passphrase), KR), user ID',
        'Public ring: + owner trust, certificates, cert trust, key legitimacy',
        'X.509 single path vs PGP many paths (web of trust)',
        'Legitimacy F if a fully trusted certificate (John: P → F after Ted’s cert)',
      ],
      quiz: [
        ['A PGP key ID is:', ['The whole public key', 'Least significant 64 bits of the public key', 'The passphrase', 'The user’s e-mail'], 1, 'KU mod 2⁶⁴.'],
        ['The private key in the private key ring is protected by:', ['Nothing', 'A key derived from the hash of the user’s passphrase', 'The CA', 'Radix-64'], 1, 'E_H(P).'],
        ['In PGP, certificates can be signed by:', ['Only a CA', 'Anyone in the ring', 'Only the owner', 'Only the government'], 1, 'Slide 74.'],
        ['John’s key became fully legitimate after:', ['Anne’s certificate', 'Ted’s fully trusted certificate', 'Bob deleted it', 'Alice changed trust'], 1, 'Table 16.11.'],
        ['The three introducer trust levels are:', ['High, medium, low', 'Full, partial, none', 'Root, CA, user', '1, 2, 3'], 1, 'Slide 75.'],
      ],
    },
    {
      id: 'cns-m17-4',
      title: 'MIME and S/MIME',
      summary: 'Why SMTP needed MIME, MIME headers, content types and transfer encodings, then S/MIME’s four message types, its algorithms and PGP vs S/MIME.',
      minutes: 30,
      brief: [
        'SMTP limits: no binary/executables, 7-bit ASCII only (no national characters), size limits',
        'MIME adds headers, content types and transfer encodings (7bit, 8bit, binary, quoted-printable, base64)',
        'S/MIME = MIME + security: enveloped, signed, clear-signed, signed-and-enveloped data',
        'Algorithms: SHA-1 (MD5), DSS/RSA signatures, DH/RSA for session keys, 3DES (AES, RC2/40), HMAC-SHA1',
      ],
      diagram: {
        title: 'Where MIME sits (Fig. 16.23)',
        mermaid: `flowchart LR
  UA1["User agent"] -->|"non-ASCII data"| M1["MIME"]
  M1 -->|"7-bit ASCII"| MTA1["MTA"]
  MTA1 -->|"7-bit ASCII"| MTA2["MTA"]
  MTA2 -->|"7-bit ASCII"| M2["MIME"]
  M2 -->|"non-ASCII data"| UA2["User agent"]`,
        hook: '"MIME translates, S/MIME secures." MIME turns any data into 7-bit text and back; S/MIME adds encryption and signatures on top.',
      },
      points: `### Why MIME (slide 85)
SMTP (RFC 5322 mail) **cannot send executables/binary objects**, **cannot carry 8-bit national characters** (7-bit ASCII only), and servers **reject large messages**. MIME fixes this while staying compatible.

### MIME headers
**MIME-Version · Content-Type · Content-Transfer-Encoding · Content-ID · Content-Description**.

### Seven MIME content types (PYQ)
**Text** (plain, enriched) · **Multipart** (mixed, parallel, alternative, digest) · **Message** (rfc822, partial, external-body) · **Image** (jpeg, gif) · **Video** (mpeg) · **Audio** (basic) · **Application** (PostScript, octet-stream).

### Transfer encodings
7bit · 8bit · binary · **quoted-printable** (mostly-ASCII text) · **base64** (binary → ASCII, same idea as Radix-64) · x-token.

### S/MIME functionality (slide 86)
1. **Enveloped data** — encrypted content + content-encryption keys encrypted for one or more recipients.
2. **Signed data** — digest signed with the signer's private key; content + signature **base64** encoded → only S/MIME-capable recipients can read.
3. **Clear-signed data** — only the **signature** is base64 encoded → anyone can read the content, only S/MIME users can verify.
4. **Signed and enveloped** — nest signing and encryption either way.

### S/MIME algorithms (Table 19.5)
| Function | Requirement |
|---|---|
| Digest for signature | MUST SHA-1; receiver SHOULD MD5 (compatibility) |
| Signature | MUST DSS; SHOULD RSA (512–1024-bit keys) |
| Session-key encryption | SHOULD Diffie–Hellman; MUST RSA (512–1024) |
| Message encryption | MUST 3DES; SHOULD AES; SHOULD RC2/40 |
| MAC | Receiver MUST HMAC-SHA1; sender SHOULD HMAC-SHA1 |`,
      extras: [
        table('PGP vs S/MIME', ['Point', 'PGP', 'S/MIME'], [
          ['Trust', 'Web of trust (users sign each other)', 'X.509 certificates from CAs (hierarchy)'],
          ['Typical users', 'Individuals', 'Organisations / enterprise mail'],
          ['Encoding', 'Radix-64', 'MIME base64 content types'],
          ['Algorithms', 'CAST/IDEA/3DES, RSA/ElGamal, DSS/RSA, SHA-1', '3DES/AES, RSA/DH, DSS/RSA, SHA-1'],
          ['Standard', 'OpenPGP (RFC 4880)', 'IETF S/MIME (RFC 5751)'],
        ]),
      ],
      pyq: [
        { topic: 'S/MIME and MIME', asked: [
          ['2021', 'Discuss the seven types of MIME content type.'],
          ['2024', 'Explain the cryptographic algorithms used in S/MIME and describe S/MIME certificate processing.'],
          ['2024', 'Explain how Secure/Multipurpose Internet Mail Extension is supported in e-mail security with S/MIME messages.'],
          ['2022', 'Describe the S/MIME message content types. How is compression achieved in S/MIME?'],
          ['2017', 'What are the key algorithms used in S/MIME? What header fields are defined in MIME?'],
          ['2022', 'Differentiate between MIME and S/MIME in detail.'],
        ] },
        { topic: 'PGP', asked: [
          ['2025', 'Apply the difference between PGP and S/MIME in terms of encryption methods, key management and real-world applications.'],
          ['2021', 'Explain S/MIME and the difference between S/MIME and PGP.'],
        ] },
      ],
      exam: {
        two: ['What is S/MIME?', 'Secure/Multipurpose Internet Mail Extension: an enhancement of MIME that adds signing and encryption to e-mail using X.509 certificates (enveloped, signed, clear-signed and signed-and-enveloped data).'],
        five: [
          'Differentiate MIME and S/MIME.',
          '• MIME: fixes SMTP limits (binary, 8-bit, size), headers, content types, encodings — no security\n• S/MIME: adds enveloped/signed/clear-signed data, certificates, algorithms\n• Table',
        ],
        ten: [
          'Explain S/MIME: functionality, cryptographic algorithms and comparison with PGP.',
          '1. SMTP limitations → MIME (headers, 7 content types, encodings)\n2. S/MIME four data types\n3. Algorithm table (MUST/SHOULD)\n4. Certificate processing (X.509, CA)\n5. PGP vs S/MIME table\n\nExaminer gives marks for: four data types, algorithm table, comparison.',
        ],
      },
      traps: [
        { mistake: 'Saying clear-signed data hides the content', fix: 'Clear-signed leaves the content readable; only the signature is base64.' },
        { mistake: 'Saying S/MIME uses a web of trust', fix: 'S/MIME uses X.509 certificates from CAs.' },
      ],
      card: [
        'SMTP limits: no binary, 7-bit only, size → MIME',
        'MIME headers: Version, Content-Type, Transfer-Encoding, ID, Description',
        '7 types: text, multipart, message, image, video, audio, application',
        'S/MIME: enveloped, signed, clear-signed, signed+enveloped',
        'Algorithms: SHA-1, DSS/RSA, DH/RSA, 3DES (AES), HMAC-SHA1',
      ],
      quiz: [
        ['SMTP is restricted to:', ['8-bit binary', '7-bit ASCII', 'Unicode', 'Base64'], 1, 'Slide 85.'],
        ['Which S/MIME type lets non-S/MIME users still read the content?', ['Enveloped', 'Signed', 'Clear-signed', 'Signed and enveloped'], 2, 'Only the signature is encoded.'],
        ['S/MIME MUST support which message encryption?', ['RC4', 'Triple DES', 'DES only', 'IDEA'], 1, 'Table 19.5.'],
        ['Which is a MIME content type?', ['Firewall', 'Multipart', 'Kerberos', 'Radix'], 1, 'Seven types.'],
        ['S/MIME trust is based on:', ['Web of trust', 'X.509 certificates', 'Passwords', 'Kerberos tickets'], 1, 'CA hierarchy.'],
      ],
    },
  ],
  [
    ['PGP was developed by:', ['Ron Rivest', 'Phil Zimmermann', 'Whitfield Diffie', 'Taher ElGamal'], 1, 'Slide 58.', 'easy'],
    ['PGP digital signature uses:', ['SHA-1 with RSA or DSS', 'MD5 only', 'AES', 'RC4'], 0, 'Slide 59.', 'easy'],
    ['In PGP, the message is encrypted with:', ['Receiver’s public key directly', 'A one-time symmetric session key', 'Sender’s private key', 'Radix-64'], 1, 'Hybrid.', 'easy'],
    ['PGP order of operations:', ['Encrypt, sign, compress', 'Sign, compress, encrypt, radix-64', 'Compress, sign, encrypt', 'Radix-64, sign, encrypt'], 1, 'Slide 64.', 'medium'],
    ['Encryption after compression helps because:', ['Compressed data has less redundancy', 'It is faster to sign', 'It hides the key ID', 'It adds CRC'], 0, 'Slide 64.', 'medium'],
    ['Radix-64 of bits 100100 011001 101010 001000 is:', ['kZmI', 'kZqI', 'bmV3', 'kYqI'], 1, 'Slide error corrected.', 'hard'],
    ['Radix-64 value 25 maps to:', ['Z', 'z', 'Y', '9'], 0, '0–25 = A–Z.', 'medium'],
    ['The PGP signature component includes:', ['Leading two octets of the message digest', 'The passphrase', 'The session key in clear', 'The CRL'], 0, 'Slide 71.', 'hard'],
    ['A PGP key ID is computed as:', ['KU mod 2⁶⁴', 'H(passphrase)', 'KU mod 2³²', 'Timestamp'], 0, 'Slide 72.', 'medium'],
    ['X.509 has a single trust path, while PGP has:', ['None', 'Multiple paths from fully or partially trusted introducers', 'Only the root', 'Only one introducer'], 1, 'Slide 74.', 'easy'],
    ['Key legitimacy in PGP is determined by:', ['The key length', 'Introducer and certificate trusts', 'The timestamp', 'The e-mail domain'], 1, 'Slide 75.', 'medium'],
    ['MIME encoding that converts binary to ASCII:', ['quoted-printable', 'base64', '7bit', 'binary'], 1, 'Same idea as Radix-64.', 'medium'],
    ['S/MIME signed data (not clear-signed) can be viewed by:', ['Anyone', 'Only recipients with S/MIME capability', 'No one', 'Only the CA'], 1, 'Slide 86.', 'medium'],
    ['S/MIME session-key encryption MUST support:', ['RSA (512–1024 bits)', 'ElGamal', 'ECC', 'DES'], 0, 'Table 19.5.', 'hard'],
    ['Which is NOT one of the seven MIME content types?', ['Text', 'Image', 'Certificate', 'Application'], 2, 'Seven types.', 'medium'],
    ['MIME was created because SMTP cannot:', ['Send text', 'Send binary objects and 8-bit characters', 'Use TCP', 'Use DNS'], 1, 'Slide 85.', 'easy'],
    ['PGP alternative to RSA for session-key encryption is:', ['ElGamal', 'DES', 'MD5', 'RC4'], 0, 'Slide 61.', 'easy'],
    ['Radix-64 appends what to detect errors?', ['A MAC', 'A CRC', 'A signature', 'A timestamp'], 1, 'Slide 65.', 'medium'],
  ]
);
