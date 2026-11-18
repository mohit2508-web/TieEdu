// Module 18 — Web Security: SSL/TLS (Term 3, slides 88–114)
import { cnsModule } from './helpers';
import { table } from '../nineBlocks';

export const module18 = cnsModule(
  18,
  'Web Security: SSL / TLS',
  'Web threats and where security can sit in the stack, the SSL architecture, session vs connection, master secret and key material, the record, change-cipher-spec and alert protocols, and the four-phase handshake.',
  [
    {
      id: 'cns-m18-1',
      title: 'Web Security Approaches and SSL Architecture',
      summary: 'Threats to the web, security at network (IPSec), transport (SSL/TLS) or application level, the four SSL protocols, and the difference between an SSL session and an SSL connection.',
      minutes: 30,
      brief: [
        'Web threats: integrity, confidentiality, denial of service, authentication',
        'Three placements: IP/IPSec (network), SSL/TLS (transport), S/MIME/Kerberos (application)',
        'SSL: Netscape, v3 → standardised as TLS; runs on TCP; two layers: Record + (Handshake, Change Cipher Spec, Alert, HTTP)',
        'Session = association created by Handshake, shareable; connection = transient link tied to one session',
      ],
      diagram: {
        title: 'SSL protocol stack (slide 100)',
        mermaid: `flowchart TB
  subgraph U["Upper layer"]
    H["SSL Handshake"]
    C["SSL Change Cipher Spec"]
    A["SSL Alert"]
    HT["HTTP"]
  end
  U --> R["SSL Record Protocol"]
  R --> T["TCP"]
  T --> I["IP"]`,
        hook: '"Three SSL helpers + HTTP ride on Record, Record rides on TCP." Handshake, Change Cipher Spec and Alert are the three SSL-specific protocols.',
      },
      points: `### Web threats (slide 88)
**Integrity** (modify data/messages) · **confidentiality** (eavesdrop) · **denial of service** · **authentication** (impersonation).

### Where security can go (slide 89)
| Level | Example | Note |
|---|---|---|
| Network | IP/IPSec | Transparent to applications |
| Transport | **SSL / TLS** over TCP | Applications such as HTTP, FTP, SMTP use it |
| Application | S/MIME, Kerberos | Tailored to one application |

### SSL facts (slide 90)
Transport-layer service · originally **Netscape** · **v3** designed with public input · became the Internet standard **TLS** · uses **TCP** for reliable end-to-end service · **two layers** of protocols.

### Session vs connection (slides 91–92)
- **Session**: association between client and server, **created by the Handshake Protocol**, defines a set of cryptographic parameters, **can be shared by several connections** (avoids costly renegotiation).
- **Connection**: a **transient**, peer-to-peer link, **associated with one session**; the two sides exchange random numbers and derive the keys from the master secret.

### Session state (slide 93)
Session identifier · peer certificate · compression method · cipher spec · master secret · is resumable.

### Connection state (slide 94)
Server and client random · server write MAC secret · client write MAC secret · server write key · client write key · initialization vectors · sequence numbers.`,
      pyq: [
        { topic: 'SSL/TLS', asked: [
          ['2026', 'Explain SSL architecture and discuss the importance of digital certificates.'],
          ['2025', 'What is the secure socket layer? Discuss it with a suitable diagram.'],
          ['2025', 'Elaborate the four protocols used in SSL and the interactions between them.'],
          ['2020', 'SSL has four protocols in two layers. The record protocol carries messages from ____, ____ and ____ protocols and application data.'],
          ['2025', 'Explain SSL architecture with a suitable diagram and example.'],
        ] },
      ],
      exam: {
        two: ['Differentiate an SSL session and an SSL connection.', 'A session is a long-lived association created by the Handshake Protocol that fixes the cryptographic parameters and can be shared; a connection is a transient link that belongs to one session and has its own keys and sequence numbers.'],
        five: [
          'Explain the SSL architecture.',
          '• Stack diagram\n• Record protocol role\n• Handshake, Change Cipher Spec, Alert in one line each\n• Session vs connection\n• State parameters',
        ],
        ten: [
          'Explain web security approaches and the SSL architecture with session and connection states.',
          '1. Threats\n2. Three placement options with diagram\n3. SSL history → TLS\n4. Stack diagram, four protocols\n5. Session vs connection and both state lists\n\nExaminer gives marks for: placement diagram, stack diagram, the two state lists.',
        ],
      },
      traps: [
        { mistake: 'Putting SSL at the network layer', fix: 'SSL/TLS is a transport-layer service above TCP; IPSec is network layer.' },
        { mistake: 'Saying each connection needs a new session', fix: 'Several connections can share one session.' },
      ],
      card: [
        'Threats: integrity, confidentiality, DoS, authentication',
        'Network = IPSec · transport = SSL/TLS · application = S/MIME, Kerberos',
        'Stack: Handshake | Change Cipher Spec | Alert | HTTP over Record over TCP',
        'Session (Handshake-created, shareable) vs connection (transient, one session)',
        'Session state: ID, peer cert, compression, cipher spec, master secret, resumable',
      ],
      quiz: [
        ['SSL operates above:', ['IP directly', 'TCP', 'UDP', 'Ethernet'], 1, 'Reliable end-to-end.'],
        ['Which is NOT an SSL-specific protocol on the Record layer?', ['Handshake', 'Change Cipher Spec', 'Alert', 'IPSec'], 3, 'Slide 100.'],
        ['An SSL session is created by:', ['Record protocol', 'Handshake protocol', 'Alert protocol', 'TCP'], 1, 'Slide 91.'],
        ['The master secret belongs to the:', ['Session state', 'Connection state', 'TCP header', 'Alert'], 0, 'Slide 93.'],
        ['SSL became standardised as:', ['IPSec', 'TLS', 'SET', 'S/MIME'], 1, 'Slide 90.'],
      ],
    },
    {
      id: 'cns-m18-2',
      title: 'SSL Cryptographic Computations: Master Secret and Key Material',
      summary: 'From pre-master secret to a 48-byte master secret using "A", "BB", "CCC" with SHA-1 inside MD5, then key material split into six secrets.',
      minutes: 25,
      brief: [
        'Client and server exchange two random numbers (CR, SR) and one pre-master secret (via RSA or DH)',
        'Master secret (48 bytes) = MD5(PM ‖ SHA-1("A" ‖ PM ‖ CR ‖ SR)) ‖ MD5(PM ‖ SHA-1("BB" …)) ‖ MD5(PM ‖ SHA-1("CCC" …))',
        'Key material: same construction with the master secret, as many blocks as needed',
        'Six secrets: client/server MAC keys, client/server write keys, client/server IVs',
      ],
      diagram: {
        title: 'Master secret from pre-master secret (Fig. 17.8)',
        mermaid: `flowchart TB
  A["'A' ‖ PM ‖ CR ‖ SR"] --> S1["SHA-1"] --> M1["MD5(PM ‖ hash)"]
  B["'BB' ‖ PM ‖ CR ‖ SR"] --> S2["SHA-1"] --> M2["MD5(PM ‖ hash)"]
  C["'CCC' ‖ PM ‖ CR ‖ SR"] --> S3["SHA-1"] --> M3["MD5(PM ‖ hash)"]
  M1 --> MS["Master secret = 16 + 16 + 16 = 48 bytes"]
  M2 --> MS
  M3 --> MS`,
        hook: '"A, BB, CCC — SHA inside, MD5 outside, three × 16 = 48." Key material repeats the trick with the master secret instead of PM.',
      },
      points: `### Master secret (slides 95, 97)
1. Client and server exchange **two random numbers** (client random CR, server random SR).
2. They agree **one pre-master secret (PM)** using a key exchange (RSA encryption of PM, or Diffie–Hellman).
3. **48-byte master secret** = three MD5 outputs (16 bytes each):
   MD5(PM ‖ SHA-1("A" ‖ PM ‖ CR ‖ SR)) ‖ MD5(PM ‖ SHA-1("BB" ‖ PM ‖ CR ‖ SR)) ‖ MD5(PM ‖ SHA-1("CCC" ‖ PM ‖ CR ‖ SR)).

### Key material (slides 96, 98–99)
1. Same construction with the **master secret M** in place of PM, prefixes "A", "BB", "CCC", … until enough bytes.
2. Split into **six secrets**:
   **client write MAC secret · server write MAC secret · client write key · server write key · client write IV · server write IV**.
3. Each direction has its own keys, so a message cannot be reflected back.

### Why two random numbers
Fresh CR and SR make every connection's keys different even when a session (PM / master secret) is reused.`,
      pyq: [
        { topic: 'SSL/TLS', asked: [
          ['2020', 'Name the hash algorithms used by SSL to provide message integrity.'],
          ['2024', 'Differentiate SSL and TLS protocols.'],
          ['2020', 'List out the applications of SSL.'],
        ] },
      ],
      exam: {
        two: ['How long is the SSL master secret and how is it formed?', '48 bytes: three 16-byte MD5 outputs, each MD5(PM ‖ SHA-1(label ‖ PM ‖ CR ‖ SR)) with labels "A", "BB" and "CCC".'],
        five: [
          'Explain how the SSL master secret and key material are generated.',
          '• CR, SR and PM exchange\n• Fig. 17.8 construction\n• Key material with M\n• Six extracted secrets (Fig. 17.10)',
        ],
        ten: [
          'Explain SSL cryptographic computations with diagrams.',
          '1. Inputs: CR, SR, PM (RSA/DH)\n2. Master secret diagram and formula\n3. Key material diagram\n4. Six secrets and their use (MAC, encryption, IV per direction)\n5. Session reuse vs fresh connection keys\n\nExaminer gives marks for: both diagrams, the 48-byte formula, all six secrets.',
        ],
      },
      traps: [
        { mistake: 'Writing MD5 inside and SHA-1 outside', fix: 'SHA-1 is applied first (inner), MD5 outer.' },
        { mistake: 'Listing only four derived keys', fix: 'Six: two MAC secrets, two write keys, two IVs.' },
      ],
      card: [
        'Inputs: client random, server random, pre-master secret',
        'MS = MD5(PM‖SHA1("A"‖PM‖CR‖SR)) ‖ … "BB" ‖ … "CCC" = 48 bytes',
        'Key material: same with MS',
        'Six: client/server MAC secret, client/server write key, client/server IV',
      ],
      quiz: [
        ['The SSL master secret is:', ['16 bytes', '32 bytes', '48 bytes', '64 bytes'], 2, '3 × 16.'],
        ['In the master-secret construction, the inner hash is:', ['MD5', 'SHA-1', 'SHA-512', 'HMAC'], 1, 'Fig. 17.8.'],
        ['How many secrets are extracted from the key material?', ['2', '4', '6', '8'], 2, 'Fig. 17.10.'],
        ['The pre-master secret is exchanged using:', ['Radix-64', 'RSA or Diffie–Hellman', 'ZIP', 'MD5'], 1, 'Key exchange.'],
        ['The first prefix label used is:', ['"A"', '"X"', '"SSL"', '"1"'], 0, '"A", "BB", "CCC".'],
      ],
    },
    {
      id: 'cns-m18-3',
      title: 'SSL Record, Change Cipher Spec and Alert Protocols',
      summary: 'How application data is fragmented, compressed, MACed, encrypted and given a header; the one-byte change-cipher-spec message; and fatal vs warning alerts.',
      minutes: 25,
      brief: [
        'Record: fragment → compress → add MAC → encrypt → append SSL record header',
        'Change Cipher Spec: a single 1-byte message (value 1) that makes the pending state current',
        'Alert: 2 bytes (level, alert); level = warning or fatal; compressed and encrypted like all SSL data',
        'Fatal: unexpected message, bad record MAC, decompression failure, handshake failure, illegal parameter',
      ],
      diagram: {
        title: 'SSL Record Protocol operation (slide 101)',
        mermaid: `flowchart TB
  A["Application data"] --> F["Fragment (≤ 2¹⁴ bytes)"]
  F --> C["Compress (optional)"]
  C --> M["Add MAC"]
  M --> E["Encrypt (fragment + MAC)"]
  E --> H["Append SSL record header<br/>(content type, version, length)"]`,
        hook: '"Fragment, Compress, MAC, Encrypt, Header" — F-C-M-E-H, top to bottom like the slide.',
      },
      points: `### Record Protocol (slide 101)
1. **Fragment** application data into blocks of at most 2¹⁴ bytes.
2. **Compress** (optional, lossless).
3. **Add a MAC** computed with the write MAC secret (and sequence number).
4. **Encrypt** the compressed fragment plus MAC with the write key.
5. **Append the record header**: content type, major/minor version, compressed length.
Provides **confidentiality** (encryption) and **message integrity** (MAC).

### Change Cipher Spec Protocol (slide 102)
- One of the 3 SSL-specific protocols using the Record protocol.
- A **single message** of **one byte with value 1**.
- Causes the **pending state to become current** → the newly negotiated cipher suite is used from now on.

### Alert Protocol (slide 103)
- Conveys SSL alerts to the peer; **2 bytes: level + alert**; compressed and encrypted like all SSL data.
- **Level**: warning (1) or **fatal (2)** — fatal closes the connection.
- **Fatal**: unexpected message, bad record MAC, decompression failure, handshake failure, illegal parameter.
- **Warning**: close notify, no certificate, bad certificate, unsupported certificate, certificate revoked, certificate expired, certificate unknown.`,
      pyq: [
        { topic: 'SSL/TLS', asked: [
          ['2025', 'Elaborate the four protocols used in SSL and highlight the interactions between them.'],
          ['2024', 'What is Transport Layer Security (TLS)?'],
          ['2020', 'With a neat diagram, explain wired and wireless TLS architecture.'],
        ] },
      ],
      exam: {
        two: ['What does the Change Cipher Spec protocol do?', 'It sends a single one-byte message (value 1) that copies the pending cryptographic state into the current state, so the newly negotiated cipher suite takes effect.'],
        five: [
          'Explain the SSL Record Protocol operation.',
          '• Diagram F-C-M-E-H\n• Fragment size, optional compression\n• MAC and encryption keys from the key material\n• Header fields\n• Services: confidentiality and integrity',
        ],
        ten: [
          'Explain the SSL Record, Change Cipher Spec and Alert protocols.',
          '1. Record operation diagram and steps\n2. Header format\n3. Change Cipher Spec format (1 byte) and role\n4. Alert format (level, alert), fatal and warning lists\n\nExaminer gives marks for: record diagram, the 1-byte CCS, both alert lists.',
        ],
      },
      traps: [
        { mistake: 'Encrypting before adding the MAC', fix: 'SSL: MAC first, then encrypt the fragment + MAC.' },
        { mistake: 'Calling "close notify" fatal', fix: 'It is a warning-level alert.' },
      ],
      card: [
        'Record: fragment (≤2¹⁴), compress, MAC, encrypt, header',
        'Change Cipher Spec = 1 byte (value 1): pending → current',
        'Alert = level + alert (2 bytes); warning or fatal',
        'Fatal: unexpected message, bad record MAC, decompression failure, handshake failure, illegal parameter',
      ],
      quiz: [
        ['The last step of the SSL Record Protocol is:', ['Compress', 'Add MAC', 'Encrypt', 'Append record header'], 3, 'Slide 101.'],
        ['The Change Cipher Spec message is:', ['48 bytes', '1 byte', '2 bytes', 'Variable'], 1, 'Slide 102.'],
        ['Which alert is fatal?', ['Close notify', 'Bad record MAC', 'Certificate expired', 'No certificate'], 1, 'Slide 103.'],
        ['The Alert protocol message has:', ['Level and alert fields', 'Only a MAC', 'A certificate', 'A random number'], 0, '2 bytes.'],
        ['The Record Protocol provides:', ['Confidentiality and integrity', 'Key exchange only', 'Routing', 'Compression only'], 0, 'Encryption + MAC.'],
      ],
    },
    {
      id: 'cns-m18-4',
      title: 'SSL Handshake Protocol (Four Phases)',
      summary: 'ClientHello and ServerHello, server certificate and key exchange, client certificate and key exchange, and finishing — every message and field in order.',
      minutes: 35,
      brief: [
        'Phase I: establish security capabilities — ClientHello, ServerHello',
        'Phase II: server authentication and key exchange — Certificate, ServerKeyExchange, CertificateRequest, ServerHelloDone',
        'Phase III: client authentication and key exchange — Certificate, ClientKeyExchange, CertificateVerify',
        'Phase IV: finish — ChangeCipherSpec + Finished from each side',
      ],
      diagram: {
        title: 'SSL handshake',
        mermaid: `sequenceDiagram
  participant C as Client
  participant S as Server
  Note over C,S: Phase I - security capabilities
  C->>S: ClientHello (version, client random, session ID, cipher suites, compression methods)
  S->>C: ServerHello (version, server random, session ID, chosen cipher, chosen compression)
  Note over C,S: Phase II - server authentication and key exchange
  S->>C: Certificate (chain)
  S->>C: ServerKeyExchange
  S->>C: CertificateRequest
  S->>C: ServerHelloDone
  Note over C,S: Phase III - client authentication and key exchange
  C->>S: Certificate
  C->>S: ClientKeyExchange
  C->>S: CertificateVerify
  Note over C,S: Phase IV - finish
  C->>S: ChangeCipherSpec + Finished
  S->>C: ChangeCipherSpec + Finished`,
        hook: '"Hello, Prove server, Prove client, Finish." 2 + 4 + 3 + 4 messages.',
      },
      points: `### Phase I — establishing security capabilities
**ClientHello**: highest SSL **version** the client supports · 32-byte **client random** · **session ID** · **cipher suite list** · **compression method list**.
**ServerHello**: version both support · 32-byte **server random** (the slide calls it "client random number" — a typo) · session ID · **selected cipher suite** · **selected compression method**.

### Phase II — server authentication and key exchange
1. **Certificate** — a chain of certificates authenticating the server.
2. **ServerKeyExchange** — server's contribution to the pre-master secret (e.g. DH public value).
3. **CertificateRequest** — asks the client to authenticate (optional): acceptable certificate types and authorities.
4. **ServerHelloDone** — no content; end of phase II.

### Phase III — client authentication and key exchange
1. **Certificate** — client's certificate chain (if requested).
2. **ClientKeyExchange** — client's contribution to the pre-master secret (e.g. PM encrypted with the server's RSA key, or its DH value).
3. **CertificateVerify** — a hash of the handshake messages signed with the client's private key, proving it owns the certificate.

### Phase IV — finalising
1. Client **ChangeCipherSpec** — moves the pending cipher suite and parameters to the active state.
2. Client **Finished** — MD5 hash + SHA hash of the handshake; ends the client's handshake.
3. Server **ChangeCipherSpec** and server **Finished** — the same for the server.

### SSL vs TLS (PYQ, 5 marks)
TLS: version 3.1+, **HMAC** instead of SSL's MAC, a **PRF** for key expansion, extra alert codes, no Fortezza, different Finished/CertificateVerify computation.`,
      pyq: [
        { topic: 'SSL/TLS', asked: [
          ['2022', 'Explain the sequence of steps in the SSL Handshake Protocol for establishing a new session. Draw the diagram.'],
          ['2022', 'Write short notes on the SSL handshake protocol.'],
          ['2024', 'Differentiate SSL and TLS protocols.'],
          ['2021', 'Brief the Secure Socket Layer (SSL). Why do we need IPSec when we can encrypt data at the application layer?'],
        ] },
      ],
      exam: {
        two: ['What does the ClientHello message contain?', 'The highest SSL version supported, a 32-byte client random number, a session ID, the list of supported cipher suites and the list of compression methods.'],
        five: [
          'Explain the four phases of the SSL handshake.',
          '• One-line purpose for each phase\n• Messages in each phase\n• Diagram (Fig. 17.13)\n• Note optional client authentication',
        ],
        ten: [
          'Explain the SSL Handshake Protocol with a diagram showing all messages.',
          '1. Purpose (negotiate suite, authenticate, build secrets)\n2. Full sequence diagram\n3. Fields of ClientHello and ServerHello\n4. Phases II–IV message by message\n5. Link to master-secret computation\n6. SSL vs TLS differences\n\nExaminer gives marks for: diagram with all 13 messages, Hello fields, Finished purpose.',
        ],
      },
      traps: [
        { mistake: 'Copying "client random number" into ServerHello', fix: 'ServerHello carries the server random number.' },
        { mistake: 'Putting ChangeCipherSpec in Phase I', fix: 'It comes in Phase IV, just before Finished.' },
        { mistake: 'Saying the client must always send a certificate', fix: 'Only if the server sends CertificateRequest.' },
      ],
      card: [
        'Phase I: ClientHello, ServerHello (version, random, session ID, cipher, compression)',
        'Phase II: Certificate, ServerKeyExchange, CertificateRequest, ServerHelloDone',
        'Phase III: Certificate, ClientKeyExchange, CertificateVerify',
        'Phase IV: ChangeCipherSpec + Finished (MD5 + SHA) both sides',
        'TLS: HMAC, PRF, more alerts',
      ],
      quiz: [
        ['Which message ends Phase II?', ['ServerHelloDone', 'Finished', 'ClientHello', 'CertificateVerify'], 0, 'No contents.'],
        ['CertificateVerify is sent by:', ['Server', 'Client', 'CA', 'Router'], 1, 'Phase III.'],
        ['ServerHello carries:', ['The client random', 'The server random and the selected cipher suite', 'Only the certificate', 'The pre-master secret'], 1, 'Slide error corrected.'],
        ['The Finished message contains:', ['MD5 hash + SHA hash', 'The master secret in clear', 'A certificate', 'Nothing'], 0, 'Fig. 17.19.'],
        ['How many phases does the SSL handshake have?', ['2', '3', '4', '6'], 2, 'Fig. 17.13.'],
      ],
    },
  ],
  [
    ['SSL/TLS provides security at the:', ['Network layer', 'Transport layer', 'Data link layer', 'Physical layer'], 1, 'Slide 89.', 'easy'],
    ['IPSec provides security at the:', ['Network layer', 'Transport layer', 'Application layer', 'Session layer'], 0, 'Slide 89.', 'easy'],
    ['Which carries Handshake, CCS, Alert and HTTP data?', ['TCP directly', 'SSL Record Protocol', 'IP', 'UDP'], 1, 'Slide 100.', 'easy'],
    ['A session can be shared by:', ['Only one connection', 'Multiple connections', 'No connections', 'Only the server'], 1, 'Slide 91.', 'easy'],
    ['Which is part of connection state?', ['Peer certificate', 'Client write MAC secret', 'Is resumable', 'Compression method'], 1, 'Slide 94.', 'medium'],
    ['Master secret length:', ['32 bytes', '48 bytes', '16 bytes', '64 bytes'], 1, 'Slide 95.', 'easy'],
    ['Master secret uses which hashes?', ['SHA-1 inside, MD5 outside', 'MD5 only', 'SHA-512', 'HMAC-SHA256'], 0, 'Fig. 17.8.', 'medium'],
    ['The Record Protocol maximum fragment size is:', ['2¹⁰ bytes', '2¹⁴ bytes', '2¹⁶ bytes', '1500 bytes'], 1, 'Standard.', 'hard'],
    ['Change Cipher Spec makes:', ['The current state pending', 'The pending state current', 'A new certificate', 'A new session ID'], 1, 'Slide 102.', 'medium'],
    ['"Certificate revoked" alert level:', ['Fatal', 'Warning', 'None', 'Critical'], 1, 'Slide 103.', 'medium'],
    ['ClientHello includes:', ['Selected cipher suite', 'List of supported cipher suites', 'Server certificate', 'Finished hash'], 1, 'Slide 107.', 'medium'],
    ['The server sends its contribution to the pre-master secret in:', ['ServerHello', 'ServerKeyExchange', 'ServerHelloDone', 'Finished'], 1, 'Slide 110.', 'medium'],
    ['The client proves possession of its certificate’s private key with:', ['ClientKeyExchange', 'CertificateVerify', 'Finished', 'ClientHello'], 1, 'Slide 112.', 'hard'],
    ['Which phase includes ChangeCipherSpec?', ['I', 'II', 'III', 'IV'], 3, 'Slide 114.', 'easy'],
    ['TLS replaced SSL’s MAC with:', ['CRC', 'HMAC', 'RSA', 'Radix-64'], 1, 'TLS change.', 'medium'],
    ['SSL was originally developed by:', ['Microsoft', 'Netscape', 'IBM', 'NIST'], 1, 'Slide 90.', 'easy'],
    ['Six secrets derived from key material include all EXCEPT:', ['Client write key', 'Server write IV', 'Pre-master secret', 'Server write MAC secret'], 2, 'PM is an input.', 'medium'],
    ['Number of SSL-specific protocols that use the Record Protocol:', ['1', '2', '3', '4'], 2, 'Handshake, CCS, Alert.', 'medium'],
  ]
);
