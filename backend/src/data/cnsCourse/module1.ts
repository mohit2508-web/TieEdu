// Module 1 — Security Basics (Term 1)
import { cnsModule } from './helpers';
import { table } from '../nineBlocks';

export const module1 = cnsModule(
  1,
  'Security Basics',
  'CIA triad, the network security model, and the X.800 vocabulary of attacks, services and mechanisms that every later answer is written in.',
  [
    {
      id: 'cns-m1-1',
      title: 'CIA Triad and the Network Security Model',
      summary: 'Confidentiality, integrity, availability — plus authentication and non-repudiation — and the standard model every exam asks you to draw.',
      minutes: 25,
      brief: [
        'Security goals = CIA: Confidentiality, Integrity, Availability',
        'Two more always asked: Authentication and Non-repudiation',
        'The network security model: sender → secure transformation → channel → transformation → receiver, with a trusted third party and an opponent',
        'Cryptography = science of secret writing; Cryptanalysis = breaking it; Cryptology = both',
      ],
      diagram: {
        title: 'Model for network security',
        mermaid: `flowchart LR
  TTP["Trusted third party<br/>distributes secret info"]
  S["Sender"] --> T1["Security-related<br/>transformation"]
  T1 --> CH["Information channel"]
  CH --> T2["Security-related<br/>transformation"]
  T2 --> R["Receiver"]
  K1["Secret info (key)"] --> T1
  K2["Secret info (key)"] --> T2
  TTP -.-> K1
  TTP -.-> K2
  O["Opponent<br/>(attacker)"] -.->|listens / alters| CH`,
        hook: 'Draw it as a sandwich: sender and receiver on the ends, a transformation box on each side of the channel, the key dropping into both boxes from the trusted third party above, and the opponent attacking the channel from below.',
      },
      points: `### The goals
1. **Confidentiality** — only the intended receiver can read the data. *Tool: encryption.*
2. **Integrity** — data is not changed in transit or storage. *Tool: hash, MAC.*
3. **Availability** — the service works when needed. *Threat: DoS/DDoS.*
4. **Authentication** — the sender is who they claim to be. *Tool: MAC, digital signature, passwords.*
5. **Non-repudiation** — the sender cannot later deny sending. *Tool: digital signature.*
6. **Access control** — only authorised users reach a resource.

### The model, in 4 tasks
1. Design an **algorithm** for the transformation (e.g. AES, RSA).
2. Generate the **secret information** (keys).
3. **Distribute and share** the keys (trusted third party, KDC, PKI).
4. Specify a **protocol** that uses the algorithm and keys to get the service.

### Words examiners expect
- **Plaintext** → **encryption** → **ciphertext** → **decryption** → plaintext.
- **Symmetric** = one shared key. **Asymmetric** = public/private key pair.
- **Cryptography** (making), **cryptanalysis** (breaking), **cryptology** (both).`,
      extras: [
        table('Goal → threat → tool (write this table in 5-mark answers)', ['Goal', 'Threat against it', 'Tool that protects it'], [
          ['Confidentiality', 'Eavesdropping, traffic analysis', 'Encryption'],
          ['Integrity', 'Modification, replay', 'Hash, MAC'],
          ['Availability', 'DoS / DDoS', 'Firewall, IDS, redundancy'],
          ['Authentication', 'Masquerade', 'MAC, signature, Kerberos'],
          ['Non-repudiation', 'Sender denies sending', 'Digital signature'],
        ]),
      ],
      pyq: [
        { topic: 'Network security model', asked: [
          ['2025', 'Illustrate the model for network security and explain each of its components.'],
          ['2024', 'Discuss the network security model with a neat diagram.'],
          ['2025', 'With help of diagram explain a model for network security.'],
        ] },
        { topic: 'CIA triad / security goals', asked: [
          ['2024', 'Define CIA Triad.'],
          ['2018', 'Consider an ATM in which users provide a PIN and a card. Give examples of confidentiality, integrity and availability requirements.'],
          ['2020', 'Discuss real-life examples where confidentiality, integrity and non-repudiation are needed, and suggest mechanisms.'],
        ] },
      ],
      exam: {
        two: ['Define the CIA triad.', 'Confidentiality: only authorised parties can read data. Integrity: data is not altered without detection. Availability: systems and data are accessible to authorised users when needed.'],
        five: [
          'Explain the security goals with one threat and one mechanism each.',
          '• Write the 5 goals (C, I, A, authentication, non-repudiation) as headings\n• One line definition each\n• One threat each (eavesdropping, modification, DoS, masquerade, denial)\n• One mechanism each (encryption, hash/MAC, firewall/redundancy, signature/MAC, signature)\n• Close with the table above',
        ],
        ten: [
          'Draw and explain the model for network security. What are its four basic tasks?',
          '1. Definition of network security (1–2 lines)\n2. Neat diagram: sender, two transformation boxes, channel, keys, trusted third party, opponent\n3. Explain each block in one line\n4. The 4 tasks: algorithm, secret information, distribution, protocol\n5. Role of the trusted third party (key distribution, dispute resolution)\n6. Example: HTTPS — AES (algorithm), session key (secret), certificate/CA (distribution), TLS (protocol)\n\nExaminer gives marks for: the diagram with all labels, the 4 tasks, and one real example.',
        ],
      },
      traps: [
        { mistake: 'Writing "authentication" and "integrity" as the same thing', fix: 'Integrity = the message did not change. Authentication = the message came from the claimed sender. A MAC gives both; a plain hash gives only integrity (and only if the hash itself is protected).' },
        { mistake: 'Leaving out the trusted third party or the opponent in the model diagram', fix: 'Both are labelled parts of the standard diagram and carry marks.' },
      ],
      card: [
        'CIA = Confidentiality, Integrity, Availability; + Authentication, Non-repudiation',
        'Model = sender → transform → channel → transform → receiver; key from trusted third party; opponent on the channel',
        '4 tasks: algorithm, secret info, distribution, protocol',
        'Cryptology = cryptography + cryptanalysis',
      ],
      quiz: [
        ['A DDoS attack mainly violates:', ['Confidentiality', 'Integrity', 'Availability', 'Non-repudiation'], 2, 'DDoS makes the service unavailable.'],
        ['Which security goal stops a sender from later denying a message?', ['Confidentiality', 'Non-repudiation', 'Availability', 'Access control'], 1, 'Non-repudiation, usually through a digital signature.'],
        ['In the network security model, keys are distributed by:', ['The opponent', 'The trusted third party', 'The information channel', 'The receiver only'], 1, 'The trusted third party distributes secret information to both sides.'],
        ['Cryptanalysis means:', ['Designing ciphers', 'Breaking ciphers without the key', 'Distributing keys', 'Compressing data'], 1, 'Cryptanalysis is the study of breaking ciphers.'],
        ['Which is NOT one of the four basic tasks of the security model?', ['Design an algorithm', 'Generate secret information', 'Compress the message', 'Specify a protocol'], 2, 'The four tasks are algorithm, secret information, distribution and protocol.'],
      ],
    },
    {
      id: 'cns-m1-2',
      title: 'X.800: Attacks, Services and Mechanisms',
      summary: 'Passive vs active attacks, the five X.800 security services and the mechanisms that provide them — the classification asked in almost every paper.',
      minutes: 30,
      brief: [
        'X.800 (OSI security architecture) has 3 parts: attacks, services, mechanisms',
        'Passive attacks: release of message contents, traffic analysis — hard to detect, so prevent them',
        'Active attacks: masquerade, replay, modification, denial of service — easy to detect, hard to prevent',
        'Services: authentication, access control, data confidentiality, data integrity, non-repudiation (+ availability)',
      ],
      diagram: {
        title: 'Classification of security attacks',
        mermaid: `flowchart TB
  A["Security attacks"] --> P["Passive<br/>(only observe)"]
  A --> AC["Active<br/>(change or create data)"]
  P --> P1["Release of message contents"]
  P --> P2["Traffic analysis"]
  AC --> A1["Masquerade"]
  AC --> A2["Replay"]
  AC --> A3["Modification of messages"]
  AC --> A4["Denial of service"]`,
        hook: 'Passive = "2 Rs that only look": Read contents, Read traffic patterns. Active = "MRMD": Masquerade, Replay, Modify, Deny.',
      },
      points: `### Passive attacks (eavesdropping, monitoring)
1. **Release of message contents** — the attacker reads the e-mail or file.
2. **Traffic analysis** — even if encrypted, the attacker learns *who* talks to *whom*, *how often*, *how long*.
- No data is changed → **very hard to detect** → defence is **prevention** (encryption).

### Active attacks (change the data stream)
1. **Masquerade** — one entity pretends to be another (often uses a replayed login).
2. **Replay** — capture a valid message and resend it later (e.g. "pay ₹500" sent twice).
3. **Modification of messages** — alter, delay or reorder a message.
4. **Denial of service** — stop normal use (flooding a server).
- Easy to **detect**, hard to **prevent** → defence is **detect and recover**.

### X.800 security services (5 + 1)
1. **Authentication** — peer entity and data origin authentication.
2. **Access control** — limit who reaches what.
3. **Data confidentiality** — protect data from disclosure (also traffic-flow confidentiality).
4. **Data integrity** — detect modification, insertion, deletion, replay.
5. **Non-repudiation** — of origin and of destination.
6. *(Availability service)* — keep the system usable.

### X.800 security mechanisms
- **Specific**: encipherment, digital signature, access control, data integrity, authentication exchange, traffic padding, routing control, notarization.
- **Pervasive**: trusted functionality, security label, event detection, security audit trail, security recovery.`,
      extras: [
        table('Passive vs active — the comparison asked as a 5-mark question', ['Point', 'Passive attack', 'Active attack'], [
          ['What it does', 'Only observes / reads', 'Modifies, creates or blocks data'],
          ['Examples', 'Release of contents, traffic analysis', 'Masquerade, replay, modification, DoS'],
          ['Detection', 'Very difficult', 'Relatively easy'],
          ['Main defence', 'Prevention (encryption, padding)', 'Detection and recovery'],
          ['Harm to system', 'None directly', 'Direct harm to data or service'],
        ]),
        table('Which mechanism gives which service (short form)', ['Service', 'Mechanisms'], [
          ['Authentication', 'Encipherment, digital signature, authentication exchange'],
          ['Access control', 'Access-control mechanism'],
          ['Confidentiality', 'Encipherment, routing control'],
          ['Traffic-flow confidentiality', 'Encipherment, traffic padding, routing control'],
          ['Integrity', 'Encipherment, signature, data-integrity mechanism'],
          ['Non-repudiation', 'Digital signature, data integrity, notarization'],
        ]),
      ],
      pyq: [
        { topic: 'Security attacks: passive vs active', asked: [
          ['2024', 'Differentiate active attacks and passive attacks.'],
          ['2022', 'Explain all types of active and passive attacks with example.'],
          ['2021', 'What is meant by Denial of Service attack? Is it an active or passive attack?'],
        ] },
        { topic: 'OSI security architecture / X.800', asked: [
          ['2025', 'Summarize the security services defined in X.800.'],
          ['2024', 'Explain the types of cryptographic attacks and security services specified by ITU-T X.800 with examples.'],
          ['2021', 'Distinguish between security attack, security mechanism and security service.'],
        ] },
      ],
      exam: {
        two: ['Differentiate passive and active attacks.', 'A passive attack only observes data (release of contents, traffic analysis) and is hard to detect, so it is prevented. An active attack modifies or creates data (masquerade, replay, modification, DoS) and is detected and recovered from.'],
        five: [
          'Explain the X.800 security services.',
          '• One line: X.800 is the OSI security architecture (ITU-T)\n• Authentication (peer entity, data origin)\n• Access control\n• Data confidentiality (connection, connectionless, selective-field, traffic-flow)\n• Data integrity (with/without recovery)\n• Non-repudiation (origin, destination)\n• One example for each',
        ],
        ten: [
          'Explain the OSI security architecture (X.800) with security attacks, services and mechanisms.',
          '1. Definition of X.800 and why it is needed (a common vocabulary)\n2. Security attacks: passive (2) and active (4) with the classification diagram and one example each\n3. Security services: the 5 categories with sub-types\n4. Security mechanisms: specific (8) and pervasive (5)\n5. Service–mechanism relation table\n6. Conclusion: attacks are countered by services, services are implemented by mechanisms\n\nExaminer gives marks for: the attack diagram, the 5 services, the two kinds of mechanisms, the relation table.',
        ],
      },
      traps: [
        { mistake: 'Calling traffic analysis an active attack', fix: 'It only observes patterns — it is passive, even when the messages are encrypted.' },
        { mistake: 'Writing "encryption prevents all attacks"', fix: 'Encryption stops release of contents; it does not stop replay, DoS or traffic analysis by itself.' },
        { mistake: 'Mixing up services and mechanisms', fix: 'Service = what you get (integrity). Mechanism = how you get it (MAC, signature).' },
      ],
      card: [
        'X.800 = attacks + services + mechanisms',
        'Passive: contents, traffic analysis — prevent',
        'Active: masquerade, replay, modification, DoS — detect & recover',
        'Services: authentication, access control, confidentiality, integrity, non-repudiation',
        'Mechanisms: specific (encipherment, signature, notarization…) and pervasive (audit trail, labels…)',
      ],
      quiz: [
        ['Traffic analysis is a:', ['Active attack', 'Passive attack', 'Security mechanism', 'Security service'], 1, 'It observes patterns without changing data.'],
        ['An attacker captures a valid "transfer ₹500" message and sends it again. This is:', ['Masquerade', 'Replay', 'Traffic analysis', 'Release of contents'], 1, 'Re-sending a captured valid message is replay.'],
        ['The usual defence against passive attacks is:', ['Detection and recovery', 'Prevention, mainly by encryption', 'Rebooting', 'Rate limiting'], 1, 'Passive attacks leave no trace, so they must be prevented.'],
        ['Notarization is an X.800:', ['Attack', 'Service', 'Specific security mechanism', 'Pervasive mechanism'], 2, 'It is one of the eight specific mechanisms.'],
        ['Which is a pervasive security mechanism?', ['Encipherment', 'Security audit trail', 'Digital signature', 'Traffic padding'], 1, 'Audit trail, security label, event detection, recovery and trusted functionality are pervasive.'],
      ],
    },
  ],
  [
    ['Which attack is hardest to detect?', ['Denial of service', 'Modification', 'Traffic analysis', 'Masquerade'], 2, 'Passive attacks change nothing, so they leave no trace.', 'easy'],
    ['An attacker floods a web server with requests. The goal violated is:', ['Integrity', 'Availability', 'Confidentiality', 'Non-repudiation'], 1, 'DoS targets availability.', 'easy'],
    ['Changing "pay A" to "pay B" in transit is:', ['Replay', 'Modification of messages', 'Masquerade', 'Traffic analysis'], 1, 'Altering content is modification.', 'easy'],
    ['Encryption alone does NOT stop:', ['Release of message contents', 'Traffic analysis', 'Reading a stolen file', 'Eavesdropping on content'], 1, 'Patterns of who-talks-to-whom stay visible; traffic padding and routing control help.', 'medium'],
    ['Non-repudiation is mainly provided by:', ['Symmetric encryption', 'Digital signature', 'Traffic padding', 'Routing control'], 1, 'Only the signer\'s private key could have produced it.', 'easy'],
    ['In the network security model, the opponent attacks:', ['The trusted third party only', 'The information channel', 'The receiver\'s keyboard', 'The algorithm design'], 1, 'The opponent sits on the channel.', 'easy'],
    ['Which pair is correctly matched?', ['Integrity — traffic padding', 'Confidentiality — encipherment', 'Availability — notarization', 'Authentication — compression'], 1, 'Encipherment provides confidentiality.', 'medium'],
    ['X.800 is defined by:', ['IETF', 'ITU-T', 'NIST', 'IEEE'], 1, 'X.800 is the ITU-T OSI security architecture.', 'medium'],
    ['Peer entity authentication is used:', ['In connectionless transfer only', 'At connection set-up, to confirm the identity of the other end', 'To compress data', 'Only after the session ends'], 1, 'It confirms the peer at connection time; data-origin authentication is for connectionless transfer.', 'hard'],
    ['A masquerade attack usually includes:', ['Only traffic analysis', 'Another active attack such as replay of captured authentication', 'Compression', 'A firewall rule'], 1, 'Replaying captured credentials is the classic way to masquerade.', 'medium'],
    ['Which is a specific security mechanism?', ['Event detection', 'Security label', 'Traffic padding', 'Security recovery'], 2, 'Traffic padding is specific; the others are pervasive.', 'hard'],
    ['Traffic-flow confidentiality protects against:', ['Message modification', 'Traffic analysis', 'Replay', 'Repudiation'], 1, 'It hides traffic patterns.', 'medium'],
    ['Which of these is NOT a goal in the extended CIA list?', ['Authentication', 'Non-repudiation', 'Compression', 'Access control'], 2, 'Compression is not a security goal.', 'easy'],
    ['Active attacks are best handled by:', ['Prevention only', 'Detection and recovery', 'Ignoring them', 'Traffic analysis'], 1, 'They are hard to prevent completely, so detect and recover.', 'medium'],
    ['The four basic tasks of the security model are algorithm, secret information, distribution and:', ['Compression', 'Protocol', 'Routing', 'Firewall'], 1, 'The fourth task is to specify a protocol.', 'easy'],
    ['Data-integrity "with recovery" means:', ['Only detecting a change', 'Detecting a change and attempting to restore the data', 'Encrypting the data twice', 'Logging users'], 1, 'With recovery: detect, then recover.', 'hard'],
    ['A user denies receiving an order that was delivered. The service needed is:', ['Non-repudiation of destination', 'Non-repudiation of origin', 'Confidentiality', 'Availability'], 0, 'Proof that the receiver received it = non-repudiation of destination.', 'hard'],
    ['Cryptology is:', ['Only making ciphers', 'Only breaking ciphers', 'Cryptography + cryptanalysis', 'Steganography'], 2, 'Cryptology covers both.', 'easy'],
  ]
);
