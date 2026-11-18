// Module 13 — Key Distribution, Needham–Schroeder & Kerberos (Term 3, slides 1–13)
import { cnsModule } from './helpers';
import { table } from '../nineBlocks';

export const module13 = cnsModule(
  13,
  'Key Distribution & Kerberos',
  'Symmetric key distribution with a KDC (flat and hierarchical), session keys, the simple KDC protocol and Needham–Schroeder, then Kerberos: AS, TGS, the six messages, multiple servers, version 4 vs 5 and realms.',
  [
    {
      id: 'cns-m13-1',
      title: 'Key Distribution Centre (KDC) and Session Keys',
      summary: 'Why n users need a KDC instead of n(n−1)/2 keys, flat vs hierarchical KDCs, session keys, and the simple KDC protocol with its replay weakness.',
      minutes: 30,
      brief: [
        'KDC shares one secret key with each member (K_Alice, K_Bob …) — only between member and KDC',
        'Session key: a fresh symmetric key between two members, used for one session only',
        'Many KDCs: flat (KDCs talk to each other) or hierarchical (local → national → international)',
        'Simple protocol: KDC sends Alice the session key plus a "ticket" locked with Bob’s key — open to replay',
      ],
      diagram: {
        title: 'Simple KDC protocol (Fig. 15.4)',
        mermaid: `sequenceDiagram
  participant A as Alice
  participant K as KDC
  participant B as Bob
  A->>K: 1. Alice, Bob
  K->>A: 2. E_KA[ K_AB , E_KB(Alice, Bob, K_AB) ]
  A->>B: 3. E_KB(Alice, Bob, K_AB)  (ticket for Bob)
  Note over A,B: Both now share session key K_AB`,
        hook: '"Ask, receive a box inside a box, pass the inner box on." The outer box opens with Alice’s key; the inner box (ticket) only Bob can open.',
      },
      points: `### Why a KDC
- n users with pairwise keys need **n(n − 1)/2** keys; with a KDC each user keeps **one** key (n keys total).
- The member–KDC key is used **only** between that member and the KDC, never between two members.

### Symmetric key distribution options (asked as "list the ways")
1. A selects a key and physically delivers it to B.
2. A third party selects and physically delivers it to A and B.
3. A and B use an old key to send a new one (one compromise exposes all later keys).
4. **A KDC** sends the key to A and B over encrypted links — the scalable choice.

### Multiple KDCs (slides 2–3)
- **Flat**: Alice's KDC₁ contacts Bob's KDCₙ, which reaches Bob.
- **Hierarchical**: local → national → international KDCs (like a tree).

### Session keys (slide 4)
A **session symmetric key between two parties is used only once** — limits damage and data available to cryptanalysts.

### Simple protocol (slide 5) and its flaw
1. Alice → KDC: "Alice, Bob".
2. KDC → Alice: E_KA(K_AB, ticket), ticket = E_KB(Alice, Bob, K_AB).
3. Alice → Bob: ticket.
- **Flaw**: no nonce or timestamp → Eve can **replay** step 2 or step 3 with an old session key.`,
      pyq: [
        { topic: 'Key distribution / KDC / Needham-Schroeder', asked: [
          ['2020', 'Define KDC. Discuss a protocol that involves a KDC for the distribution of session keys.'],
          ['2026', 'Explain symmetric key distribution techniques. Discuss the KDC method.'],
          ['2025', 'Explain the purpose and working of a KDC with a diagram.'],
          ['2017', 'List the ways in which secret keys can be distributed to two communicating partners.'],
          ['2021', 'Discuss key management approaches and their importance in real-time scenarios.'],
        ] },
      ],
      exam: {
        two: ['What is a session key?', 'A temporary symmetric key created (usually by a KDC or key agreement) for one communication session between two parties and then discarded.'],
        five: [
          'Explain the KDC and the hierarchical arrangement of KDCs.',
          '• Problem: n(n−1)/2 keys\n• KDC diagram with K_Alice … K_Betsy\n• Flat vs hierarchical KDCs (two diagrams)\n• Session keys used once',
        ],
        ten: [
          'Explain key distribution using a KDC with a protocol diagram and its weakness.',
          '1. Need and the four distribution options\n2. KDC diagram\n3. Simple protocol, three messages, what each box contains\n4. Replay weakness → nonces (Needham–Schroeder) and timestamps (Kerberos)\n5. Multiple KDCs\n\nExaminer gives marks for: protocol with correct keys on each box, the weakness, flat/hierarchical.',
        ],
      },
      traps: [
        { mistake: 'Using the member–KDC key to talk directly to another member', fix: 'Members talk with a session key from the KDC.' },
        { mistake: 'Calling the simple protocol secure', fix: 'Without nonces/timestamps it is open to replay.' },
      ],
      card: [
        'Pairwise keys n(n−1)/2; KDC needs n',
        'Distribution: physical by A, physical by third party, old key, KDC',
        'Flat vs hierarchical KDCs',
        'Session key = one session only',
        'Simple protocol: E_KA(K_AB, E_KB(…)) → replay flaw',
      ],
      quiz: [
        ['With a KDC, each of n users stores:', ['n − 1 keys', 'One long-term key', 'n² keys', 'No keys'], 1, 'Shared with the KDC.'],
        ['A session key is used:', ['Forever', 'For one session only', 'Only by the KDC', 'Only for signatures'], 1, 'Slide 4.'],
        ['In the simple KDC protocol, the ticket is encrypted with:', ['Alice’s key', 'Bob’s key', 'The session key', 'No key'], 1, 'Only Bob opens it.'],
        ['The main weakness of the simple protocol is:', ['Too many keys', 'Replay attacks', 'Uses RSA', 'No KDC'], 1, 'No freshness.'],
        ['Local → national → international KDCs form a:', ['Flat structure', 'Hierarchical structure', 'Ring', 'Mesh'], 1, 'Fig. 15.3.'],
      ],
    },
    {
      id: 'cns-m13-2',
      title: 'Needham–Schroeder Protocol',
      summary: 'Five messages with nonces Rₐ and R_B that stop replay — and the known weakness that Kerberos fixes with timestamps.',
      minutes: 25,
      brief: [
        'Alice sends a nonce Rₐ to the KDC; it comes back inside the reply → reply is fresh',
        'Ticket for Bob = E_KB(Alice, K_AB)',
        'Bob challenges with E_KAB(R_B); Alice answers E_KAB(R_B − 1) → both share K_AB',
        'Flaw (Denning–Sacco): an old compromised K_AB lets Eve replay message 3 → fixed with timestamps',
      ],
      diagram: {
        title: 'Needham–Schroeder (Fig. 15.5)',
        mermaid: `sequenceDiagram
  participant A as Alice
  participant K as KDC
  participant B as Bob
  A->>K: 1. Alice, Bob, R_A
  K->>A: 2. E_KA[ R_A, Bob, K_AB, ticket = E_KB(Alice, K_AB) ]
  A->>B: 3. E_KB(Alice, K_AB)
  B->>A: 4. E_KAB(R_B)
  A->>B: 5. E_KAB(R_B − 1)`,
        hook: '"Nonce up, nonce back; ticket across; challenge, challenge − 1." Five arrows: 2 with the KDC, 3 between Alice and Bob.',
      },
      points: `### Messages
1. **Alice → KDC**: Alice, Bob, **Rₐ** (Alice's nonce).
2. **KDC → Alice**: E_KA(Rₐ, Bob, K_AB, ticket), ticket = **E_KB(Alice, K_AB)**. Rₐ proves the reply is fresh.
3. **Alice → Bob**: the ticket.
4. **Bob → Alice**: **E_KAB(R_B)** — challenge.
5. **Alice → Bob**: **E_KAB(R_B − 1)** — proves Alice holds K_AB.

### Why each element
- Rₐ: stops replay of message 2.
- Bob's name inside message 2: stops Eve redirecting the request.
- R_B / R_B − 1: Bob checks Alice is live and holds the key.

### Weakness
Bob cannot tell whether the ticket (message 3) is fresh. If an **old K_AB is compromised**, Eve can replay that old ticket and answer Bob's challenge (Denning–Sacco). **Fix: timestamps** (Kerberos) or Bob's nonce inside the ticket (Otway–Rees).`,
      pyq: [
        { topic: 'Key distribution / KDC / Needham-Schroeder', asked: [
          ['2025', 'Explain the Needham–Schroeder protocol using a neat diagram.'],
        ] },
        { topic: 'Authentication protocols / passwords', asked: [
          ['2019', 'Discuss the need for mutual authentication and explain a method to achieve it.'],
          ['2025', 'Describe challenge–response authentication mechanisms with a suitable diagram.'],
          ['2021', 'Describe client–server mutual authentication with an example flow diagram.'],
        ] },
      ],
      exam: {
        two: ['Why does Alice send R_B − 1 in Needham–Schroeder?', 'To prove she decrypted Bob’s challenge with K_AB; sending R_B unchanged could be a replay of Bob’s own message.'],
        five: [
          'Explain the Needham–Schroeder protocol.',
          '• Five-message sequence diagram\n• Content of each message, keys used\n• Role of nonces\n• Weakness and fix',
        ],
        ten: [
          'Explain the Needham–Schroeder protocol and its weakness. How does Kerberos overcome it?',
          '1. Diagram with all five messages and the legend of keys\n2. Purpose of each message\n3. Replay of message 3 with an old compromised key\n4. Fix: timestamps (Kerberos) / nonce in ticket\n5. Kerberos outline (AS + TGS)\n\nExaminer gives marks for: complete diagram, nonce roles, the flaw, the fix.',
        ],
      },
      traps: [
        { mistake: 'Putting Bob’s nonce in message 1', fix: 'Message 1 carries Alice’s nonce Rₐ; Bob’s R_B appears in message 4.' },
        { mistake: 'Encrypting the ticket with Alice’s key', fix: 'The ticket is E_KB(Alice, K_AB) — inside Alice’s box but locked for Bob.' },
      ],
      card: [
        '1 A→KDC: A, B, Rₐ · 2 KDC→A: E_KA(Rₐ, B, K_AB, E_KB(A, K_AB))',
        '3 A→B: ticket · 4 B→A: E_KAB(R_B) · 5 A→B: E_KAB(R_B − 1)',
        'Flaw: old K_AB → replay ticket; fix timestamps (Kerberos)',
      ],
      quiz: [
        ['How many messages are in Needham–Schroeder?', ['3', '4', '5', '6'], 2, 'Fig. 15.5.'],
        ['Message 5 contains:', ['E_KAB(R_B)', 'E_KAB(R_B − 1)', 'E_KA(R_A)', 'The ticket'], 1, 'Response.'],
        ['The ticket for Bob is encrypted with:', ['K_A', 'K_B', 'K_AB', 'No key'], 1, 'Bob–KDC key.'],
        ['Rₐ in message 1 protects against:', ['Replay of the KDC reply', 'Brute force', 'Traffic analysis', 'DoS'], 0, 'Freshness.'],
        ['Kerberos fixes the Needham–Schroeder weakness using:', ['Longer keys', 'Timestamps', 'RSA', 'Compression'], 1, 'Freshness of tickets.'],
      ],
    },
    {
      id: 'cns-m13-3',
      title: 'Kerberos: Servers and Operation',
      summary: 'Authentication server, ticket-granting server and the real server; the six Kerberos messages with exactly which key locks each box.',
      minutes: 40,
      brief: [
        'Kerberos = authentication protocol and KDC, designed at MIT; used by Windows (2000+)',
        'AS: the KDC — verifies the user, issues a ticket for the TGS',
        'TGS: issues tickets for real servers (Bob); real server provides the service',
        '6 messages: request TGS ticket, get it; request Bob’s ticket, get it; request access, granted (T − 1)',
      ],
      diagram: {
        title: 'Kerberos operation (Fig. 15.8)',
        mermaid: `sequenceDiagram
  participant A as Alice
  participant AS as AS
  participant TGS as TGS
  participant B as Bob (server)
  A->>AS: 1. Alice
  AS->>A: 2. E_K(A-AS)[ K(A-TGS), ticket_TGS = E_K(AS-TGS)(Alice, K(A-TGS)) ]
  A->>TGS: 3. Bob, E_K(A-TGS)(T), ticket_TGS
  TGS->>A: 4. E_K(A-TGS)(Bob, K_AB), ticket_Bob = E_K(TGS-B)(Alice, K_AB)
  A->>B: 5. E_K_AB(T), ticket_Bob
  B->>A: 6. E_K_AB(T − 1)`,
        hook: '"3 boxes, 6 arrows, 2 tickets." AS gives the TGS ticket, TGS gives Bob’s ticket, Bob proves himself with T − 1.',
      },
      points: `### The three servers (slide 9)
1. **Authentication Server (AS)** — the KDC; shares a key with each user (derived from the password).
2. **Ticket-Granting Server (TGS)** — issues tickets for real servers; shares a key with each server.
3. **Real server (Bob)** — provides the service (file, print …).

### The six messages (Fig. 15.8)
1. **Alice → AS**: her identity (in clear).
2. **AS → Alice**: E_K(A-AS)[ **K(A-TGS)** (Alice–TGS session key), **ticket for TGS** = E_K(AS-TGS)(Alice, K(A-TGS)) ]. Alice's password unlocks it — the password never travels.
3. **Alice → TGS**: Bob's name, **E_K(A-TGS)(T)** (timestamp, the authenticator), ticket for TGS.
4. **TGS → Alice**: E_K(A-TGS)(Bob, **K_AB**) and **ticket for Bob** = E_K(TGS-B)(Alice, K_AB).
5. **Alice → Bob**: **E_KAB(T)** and the ticket for Bob.
6. **Bob → Alice**: **E_KAB(T − 1)** — mutual authentication.

### Why two servers
- The AS step (password) is done **once per login**; the TGS ticket is reused for many services → **single sign-on** without typing the password again.
- Timestamps T stop replay (clocks must be synchronised).

### Slide legend trap
The legend on slide 10 swaps two labels: in the figure the **ticket for TGS** is locked with the **AS–TGS key**, and the timestamp in message 3 is locked with the **Alice–TGS session key**. Write it as above.`,
      extras: [
        table('Keys in Kerberos', ['Key', 'Shared by', 'Locks'], [
          ['K(A-AS)', 'Alice and AS (from password)', 'Message 2'],
          ['K(AS-TGS)', 'AS and TGS', 'Ticket for TGS'],
          ['K(A-TGS)', 'Alice and TGS (session key)', 'Timestamp in 3, reply 4'],
          ['K(TGS-B)', 'TGS and Bob', 'Ticket for Bob'],
          ['K_AB', 'Alice and Bob (session key)', 'Messages 5 and 6'],
        ]),
      ],
      pyq: [
        { topic: 'Kerberos', asked: [
          ['2024', 'Explain the Kerberos protocol for key distribution with a suitable diagram.'],
          ['2025', 'Identify the main components of Kerberos and explain the client–KDC/TGS and client–server exchanges with a diagram.'],
          ['2024', 'What is Kerberos? Explain how Kerberos version 4 provides authenticated services.'],
          ['2021', 'Describe Kerberos, its requirements and function with an example.'],
          ['2022', 'In the context of Kerberos, what is a principal?'],
          ['2024', 'In Kerberos, what does the Ticket Granting Ticket (TGT) allow?'],
        ] },
      ],
      exam: {
        two: ['What does the Ticket-Granting Ticket allow in Kerberos?', 'It lets the client request service tickets from the TGS for different servers without entering the password again (single sign-on) during its lifetime.'],
        five: [
          'Explain the roles of AS, TGS and the real server in Kerberos.',
          '• Fig. 15.7 overview with 6 steps\n• AS = KDC, verifies user, issues TGT\n• TGS issues server tickets\n• Real server checks ticket + authenticator\n• Benefit: single sign-on, password never sent',
        ],
        ten: [
          'Explain the working of Kerberos with a neat diagram.',
          '1. Definition, MIT, components\n2. Full Fig. 15.8 with every box and key labelled\n3. Purpose of each message\n4. Keys table\n5. Timestamps and mutual authentication (T − 1)\n6. Different servers: repeat only last 4 steps\n\nExaminer gives marks for: the 6-message diagram with correct keys, the purpose of TGS, mutual authentication.',
        ],
      },
      traps: [
        { mistake: 'Sending the password to the AS', fix: 'Only the name is sent; the password-derived key decrypts message 2 locally.' },
        { mistake: 'Locking the ticket for Bob with K_AB', fix: 'Ticket for Bob is locked with the TGS–Bob key.' },
        { mistake: 'Copying the swapped legend from slide 10', fix: 'Ticket for TGS = AS–TGS key; timestamp in message 3 = Alice–TGS session key.' },
      ],
      card: [
        'AS (KDC) → TGT; TGS → service ticket; Bob → service',
        '1 Alice · 2 E_KA-AS(K_A-TGS, TGT) · 3 Bob, E(T), TGT',
        '4 E_KA-TGS(Bob, K_AB), ticket_B · 5 E_KAB(T), ticket_B · 6 E_KAB(T−1)',
        'Password never sent; timestamps stop replay; single sign-on',
      ],
      quiz: [
        ['In Kerberos, the AS issues:', ['Service tickets', 'A ticket for the TGS', 'Certificates', 'Passwords'], 1, 'TGT.'],
        ['The ticket for Bob is encrypted with:', ['Alice–Bob key', 'TGS–Bob key', 'Alice–AS key', 'Alice–TGS key'], 1, 'Only Bob opens it.'],
        ['Bob proves his identity in message 6 by sending:', ['E_KAB(T − 1)', 'The ticket', 'His password', 'E_KAB(T)'], 0, 'Mutual authentication.'],
        ['Kerberos uses timestamps to prevent:', ['Replay', 'Brute force', 'DoS', 'Malware'], 0, 'Freshness.'],
        ['Kerberos was designed at:', ['Stanford', 'MIT', 'IBM', 'NIST'], 1, 'Slide 7.'],
      ],
    },
    {
      id: 'cns-m13-4',
      title: 'Kerberos: Multiple Servers, Version 4 vs 5, Realms and Attacks',
      summary: 'Reusing the TGS ticket for other servers, the five v4→v5 differences, realms for cross-organisation use, Kerberos requirements and its weaknesses.',
      minutes: 25,
      brief: [
        'For another server Alice repeats only the last four steps (TGT reused)',
        'v5 vs v4: longer ticket lifetime, renewable tickets, any symmetric algorithm, ASN.1 encoding, more overhead',
        'Realm = a set of users and servers under one AS/TGS; inter-realm keys allow remote tickets',
        'Requirements: secure, reliable, transparent, scalable',
      ],
      diagram: {
        title: 'Cross-realm request',
        mermaid: `flowchart LR
  A["Alice in Realm 1"] --> AS1["AS₁: TGT for TGS₁"]
  AS1 --> TGS1["TGS₁: ticket for remote TGS₂<br/>(inter-realm key)"]
  TGS1 --> TGS2["TGS₂ (Realm 2): ticket for server Bob"]
  TGS2 --> B["Bob in Realm 2"]`,
        hook: '"Home AS once, home TGS → remote TGS → remote server." Realms chain TGSs through shared inter-realm keys.',
      },
      points: `### Using different servers (slide 11)
Alice keeps her TGS ticket and **repeats only the last four steps** (3–6) for each new server.

### Version 4 vs version 5 (slide 12)
1. v5 has a **longer ticket lifetime** (v4: 8-bit field × 5 min ≈ 21 h max).
2. v5 allows tickets to be **renewed** (and forwarded/postdated).
3. v5 accepts **any symmetric-key algorithm** (v4: DES only).
4. v5 uses a different protocol for describing data types (**ASN.1**).
5. v5 has **more overhead** than v4.
(Also: v5 supports non-IP addresses, inter-realm without n² keys, and removes double encryption.)

### Realms (slide 13)
- Each **realm** = one AS + TGS + its users/servers.
- A user may get a ticket for a **local** or a **remote** server: the local TGS issues a ticket for the remote TGS using a shared inter-realm key.

### Requirements (PYQ "four requirements")
**Secure** (eavesdropper cannot impersonate), **reliable** (distributed backup servers), **transparent** (user types the password once), **scalable** (many clients and servers).

### Attacks / limitations (PYQ)
- **Password guessing** (offline attack on message 2).
- **Replay** within the timestamp window; needs **clock synchronisation**.
- KDC is a **single point of failure** and a high-value target.
- Compromised client machine reveals tickets.`,
      pyq: [
        { topic: 'Kerberos', asked: [
          ['2025', 'Give the difference between Kerberos version 4 and 5.'],
          ['2025', 'Rephrase the various attacks on Kerberos and write the four requirements of Kerberos.'],
          ['2021', 'Discuss the four requirements of Kerberos.'],
          ['2017', 'Client C wants to communicate with server S using Kerberos. How can it be achieved?'],
        ] },
      ],
      exam: {
        two: ['List the four requirements of Kerberos.', 'Secure, reliable, transparent and scalable.'],
        five: [
          'Differentiate Kerberos version 4 and version 5.',
          '• Five slide points (lifetime, renewal, any algorithm, ASN.1, overhead)\n• Extra: forwarding, inter-realm, non-IP addresses\n• Table form',
        ],
        ten: [
          'Explain Kerberos realms and the use of different servers; discuss the limitations of Kerberos.',
          '1. Repeating steps 3–6 for new servers\n2. Realm definition, cross-realm diagram\n3. v4 vs v5 table\n4. Requirements\n5. Attacks: password guessing, replay window, clock sync, single point of failure\n\nExaminer gives marks for: cross-realm diagram, v4/v5 table, at least three limitations.',
        ],
      },
      traps: [
        { mistake: 'Saying Alice repeats all six steps for every server', fix: 'Only the last four; the TGS ticket is reused.' },
        { mistake: 'Saying v5 is lighter than v4', fix: 'v5 has more overhead.' },
      ],
      card: [
        'New server → repeat last 4 steps',
        'v5: longer lifetime, renewable, any cipher, ASN.1, more overhead',
        'Realm = AS + TGS + users/servers; inter-realm keys',
        'Requirements: secure, reliable, transparent, scalable',
        'Weaknesses: password guessing, replay window, clock sync, single point of failure',
      ],
      quiz: [
        ['To use another server Alice repeats:', ['All 6 steps', 'The last 4 steps', 'Only step 1', 'Nothing'], 1, 'Slide 11.'],
        ['Which is a Kerberos v5 feature?', ['DES only', 'Renewable tickets', 'Shorter lifetime', 'Less overhead'], 1, 'Slide 12.'],
        ['A Kerberos realm is:', ['A password', 'A domain with its own AS and TGS', 'A ticket', 'An encryption mode'], 1, 'Slide 13.'],
        ['Which is NOT a Kerberos requirement?', ['Secure', 'Reliable', 'Transparent', 'Anonymous'], 3, 'Four requirements.'],
        ['Kerberos needs synchronised clocks because of:', ['Timestamps', 'RSA', 'Hashing', 'Realms'], 0, 'Replay checks.'],
      ],
    },
  ],
  [
    ['Number of pairwise symmetric keys for 50 users without a KDC:', ['50', '1225', '2500', '100'], 1, '50 × 49 / 2.', 'medium'],
    ['The KDC shares a secret key with:', ['Nobody', 'Each member individually', 'Only servers', 'Only the TGS'], 1, 'Slide 4.', 'easy'],
    ['Hierarchical KDCs are arranged as:', ['Local, national, international', 'Flat chain', 'Ring', 'Peer-to-peer'], 0, 'Fig. 15.3.', 'easy'],
    ['In Needham–Schroeder, Bob’s challenge is:', ['E_KAB(R_B)', 'E_KB(Alice)', 'R_A', 'T − 1'], 0, 'Message 4.', 'medium'],
    ['The Needham–Schroeder weakness involves:', ['Replay of the ticket with an old compromised session key', 'Weak RSA', 'Short hashes', 'No KDC'], 0, 'Denning–Sacco.', 'hard'],
    ['In Kerberos, message 1 contains:', ['Alice’s password', 'Alice’s identity only', 'The session key', 'Bob’s ticket'], 1, 'In clear.', 'easy'],
    ['The TGS ticket is locked with the key shared by:', ['Alice and AS', 'AS and TGS', 'TGS and Bob', 'Alice and Bob'], 1, 'Only the TGS opens it.', 'medium'],
    ['K_AB in Kerberos is created by:', ['Alice', 'Bob', 'TGS', 'AS'], 2, 'Message 4.', 'medium'],
    ['Message 6 in Kerberos gives:', ['Mutual authentication (server proves itself)', 'The TGT', 'A password', 'A certificate'], 0, 'E_KAB(T − 1).', 'easy'],
    ['Single sign-on in Kerberos comes from:', ['Reusing the TGS ticket', 'Storing passwords on servers', 'RSA keys', 'Realms'], 0, 'Password once.', 'medium'],
    ['Kerberos v4 supports which cipher?', ['Any', 'DES only', 'AES only', 'RC4 only'], 1, 'v5 any algorithm.', 'medium'],
    ['ASN.1 encoding is used in:', ['Kerberos v4', 'Kerberos v5', 'Both', 'Neither'], 1, 'Slide 12.', 'medium'],
    ['A known attack on Kerberos is:', ['Offline password guessing on the AS reply', 'Birthday attack on AES', 'ECB penguin', 'Radix-64'], 0, 'Password-derived key.', 'hard'],
    ['The simple KDC protocol (Fig. 15.4) lacks:', ['Encryption', 'Nonces / timestamps', 'A KDC', 'A session key'], 1, 'Replay weakness.', 'medium'],
    ['Cross-realm tickets require:', ['A shared key between the two TGSs', 'Same passwords', 'Public keys only', 'No AS'], 0, 'Inter-realm key.', 'hard'],
    ['A principal in Kerberos is:', ['A firewall', 'A user or service that has a Kerberos identity', 'A key length', 'A realm'], 1, 'Named entity.', 'medium'],
    ['Distributing a new key under an old key has the risk that:', ['It is slow', 'One compromised key exposes all later keys', 'It needs RSA', 'It cannot work'], 1, 'Chain of trust.', 'medium'],
    ['The AS in Kerberos plays the role of:', ['Real server', 'KDC', 'Firewall', 'CA'], 1, 'Slide 9.', 'easy'],
  ]
);
