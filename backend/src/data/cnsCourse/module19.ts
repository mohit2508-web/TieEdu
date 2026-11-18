// Module 19 — IPSec and SET (Term 3, slides 115–135)
import { cnsModule } from './helpers';
import { table } from '../nineBlocks';

export const module19 = cnsModule(
  19,
  'IPSec & Secure Electronic Transaction',
  'IPSec at the network layer: transport vs tunnel mode, AH and ESP formats and steps, security associations and benefits; then SET: why SSL is not enough for payments, the participants, the nine steps and the dual signature.',
  [
    {
      id: 'cns-m19-1',
      title: 'IPSec: Overview, Transport Mode and Tunnel Mode',
      summary: 'IPSec secures IP itself. Learn its benefits and uses, the two modes with their packet pictures, and security associations.',
      minutes: 30,
      brief: [
        'IPSec provides security at the network layer — transparent to applications and users',
        'Transport mode: protects the IP payload (transport-layer data); original IP header kept',
        'Tunnel mode: protects the whole IP packet, then adds a new IP header — gateway-to-gateway VPNs',
        'Security Association (SA): one-way relationship identified by SPI + destination address + protocol (AH/ESP)',
      ],
      diagram: {
        title: 'Transport mode vs tunnel mode',
        mermaid: `flowchart TB
  subgraph TR["Transport mode"]
    T1["IP-H | IPSec-H | transport payload | IPSec-T"]
  end
  subgraph TU["Tunnel mode"]
    U1["NEW IP-H | IPSec-H | original IP-H + payload | IPSec-T"]
  end
  TR --> N1["Host ↔ host (end-to-end)"]
  TU --> N2["Gateway ↔ gateway (VPN), inner addresses hidden"]`,
        hook: '"Transport protects the parcel; tunnel puts the whole parcel, label and all, inside a new box with a new label."',
      },
      points: `### Why IPSec (slide 115)
- Security at the **network layer**, so **all** applications (mail, web, file transfer) are protected without change.
- Benefits (PYQ): transparent to applications and users · strong security at the perimeter when used in a firewall/router · can secure routing (advertisements, redirects) · supports **VPNs** and remote access.

### Transport mode (slide 116)
1. Protects **what the transport layer hands to the network layer** — the IP **payload**.
2. IPSec header/trailer inserted **between the IP header and the payload**.
3. Used **end-to-end between hosts**.

### Tunnel mode (slide 117)
1. Protects the **entire IP packet** including its header.
2. Applies IPSec to the whole packet, then adds a **new IP header**.
3. Used **between gateways/proxies** (VPN): outer header P1 ↔ P2, inner header A ↔ B is encrypted (slide 128), so internal addresses are hidden.

### Comparison (slide 118)
- Transport: IPSec layer sits **between the transport and network layers**.
- Tunnel: network layer → IPSec layer → **new** network layer.

### Security Association (SA)
- One-way logical connection that fixes the protocol, algorithms and keys.
- Identified by **Security Parameter Index (SPI)**, destination IP address, and security protocol (AH or ESP).
- Stored in the **SA Database (SAD)**; the **Security Policy Database (SPD)** decides which traffic gets which protection.
- Keys are negotiated by **IKE** (ISAKMP/Oakley). SAs can be combined (transport adjacency, iterated tunnelling).`,
      pyq: [
        { topic: 'IPSec', asked: [
          ['2020', 'Define IPSec. Distinguish between the two modes of IPSec.'],
          ['2024', 'Differentiate transport and tunnel mode in IPsec.'],
          ['2024', 'Explain the IP security protocol and its modes of operation.'],
          ['2023', 'List the benefits of IPSec.'],
          ['2025', 'Give an overview of IP security.'],
          ['2025', 'Write a note on combinations of SAs in IPsec.'],
          ['2020', 'What do you mean by IP security policy?'],
        ] },
      ],
      exam: {
        two: ['Differentiate transport and tunnel mode.', 'Transport mode protects only the IP payload and keeps the original IP header (host-to-host); tunnel mode protects the whole IP packet and adds a new IP header (gateway-to-gateway VPNs).'],
        five: [
          'Explain the two modes of IPSec with diagrams.',
          '• Transport packet picture\n• Tunnel packet picture\n• Layer comparison (Fig. 18.6)\n• Use cases: host-to-host vs VPN',
        ],
        ten: [
          'Explain IPSec: architecture, modes, security associations and benefits.',
          '1. IPSec at network layer (Fig. 18.1)\n2. Benefits and applications\n3. Transport and tunnel diagrams + comparison\n4. SA, SPI, SAD, SPD, IKE\n5. AH and ESP introduced (next lesson)\n\nExaminer gives marks for: both mode diagrams, SA definition, benefits.',
        ],
      },
      traps: [
        { mistake: 'Saying tunnel mode keeps the original header visible', fix: 'The original header is encrypted inside; only the new header is visible.' },
        { mistake: 'Calling an SA two-way', fix: 'An SA is one-way; two-way traffic needs two SAs.' },
      ],
      card: [
        'IPSec = network layer, transparent to applications',
        'Transport: protect payload, original header, host-to-host',
        'Tunnel: protect whole packet + new header, gateway-to-gateway VPN',
        'SA (one-way) = SPI + destination + AH/ESP; SAD, SPD, IKE',
      ],
      quiz: [
        ['IPSec works at the:', ['Application layer', 'Transport layer', 'Network layer', 'Data link layer'], 2, 'Fig. 18.1.'],
        ['Which mode adds a new IP header?', ['Transport', 'Tunnel', 'Both', 'Neither'], 1, 'Slide 117.'],
        ['VPNs between two sites usually use:', ['Transport mode', 'Tunnel mode', 'No IPSec', 'SSL alert'], 1, 'Gateways.'],
        ['An SA is identified by:', ['A password', 'SPI, destination IP and protocol', 'A certificate', 'The MAC address'], 1, 'Definition.'],
        ['In transport mode, IPSec protects:', ['The whole packet', 'The IP payload', 'Only the header', 'Nothing'], 1, 'Slide 116.'],
      ],
    },
    {
      id: 'cns-m19-2',
      title: 'IPSec Protocols: Authentication Header (AH) and ESP',
      summary: 'AH gives source authentication and integrity; ESP adds privacy. Learn both formats field by field, the six ESP steps and the protocol numbers.',
      minutes: 35,
      brief: [
        'AH: source authentication + integrity, NO privacy; protocol number 51',
        'AH fields: next header, payload length, reserved, SPI, sequence number, authentication data',
        'ESP: authentication + integrity + privacy; header (SPI, sequence) and trailer (padding, pad length, next header) + auth data; protocol 50',
        'AH authenticates the whole packet except mutable IP fields; ESP authenticates header-to-trailer and encrypts payload+trailer',
      ],
      diagram: {
        title: 'ESP packet (Fig. 18.8)',
        mermaid: `flowchart LR
  IP["IP header<br/>(protocol = 50)"] --> EH["ESP header<br/>SPI · sequence no."]
  EH --> PL["Rest of payload"]
  PL --> ET["ESP trailer<br/>padding · pad length · next header"]
  ET --> AD["Authentication data"]
  EH -.- AU["Authenticated: ESP header → ESP trailer"]
  PL -.- EN["Encrypted: payload + ESP trailer"]`,
        hook: '"AH = 51 = Authentication Header only; ESP = 50 = Encrypt and authenticate." ESP order: trailer → encrypt → header → MAC → IP(50).',
      },
      points: `### Authentication Header (slides 119–121)
| Field | Size | Meaning |
|---|---|---|
| Next header | 8 bits | type of payload (TCP, UDP …) |
| Payload length | 8 bits | length of the AH in 4-byte units |
| Reserved | 16 bits | — |
| Security Parameter Index | 32 bits | identifies the SA (virtual circuit); same for all packets of a connection |
| Sequence number | 32 bits | ordering; **anti-replay** |
| Authentication data | variable | digest (HMAC) over the whole IP datagram **except fields that change in transit** (TTL, checksum) |
- Provides **source authentication and data integrity**, **not privacy**. IP protocol value **51**.

### Encapsulating Security Payload (slides 122–125)
**Steps:**
1. Add the **ESP trailer** to the payload.
2. **Encrypt** payload + trailer.
3. Add the **ESP header**.
4. Use ESP header + payload + trailer to create the **authentication data**.
5. Append the authentication data after the trailer.
6. Add the IP header with protocol value **50**.

**Fields:** SPI (32) · sequence number (32) · padding (0s) · pad length (8) · next header (8) · authentication data (variable).
- Provides **source authentication, integrity and privacy**. Authentication data at the **end** makes its calculation easier.`,
      extras: [
        table('AH vs ESP', ['Service / feature', 'AH', 'ESP'], [
          ['Access control', 'Yes', 'Yes'],
          ['Message authentication / integrity', 'Yes', 'Yes (optional)'],
          ['Anti-replay', 'Yes', 'Yes'],
          ['Confidentiality (encryption)', 'No', 'Yes'],
          ['Covers outer IP header', 'Yes (immutable fields)', 'No'],
          ['IP protocol number', '51', '50'],
        ]),
      ],
      pyq: [
        { topic: 'IPSec', asked: [
          ['2024', 'Discuss the authentication header and encapsulating security payload in detail with packet format.'],
          ['2024', 'Differentiate between the authentication header (AH) and encapsulating security payload (ESP).'],
          ['2021', 'Draw the IPSec Authentication Header and write short notes on each element.'],
          ['2022', 'Explain the IPSec ESP format.'],
          ['2022', 'Illustrate IPSEC. Define the protocols under IPSEC.'],
          ['2026', 'Explain the components of IPSec architecture. Discuss AH and ESP in detail.'],
        ] },
      ],
      exam: {
        two: ['Why was ESP introduced when AH already existed?', 'AH provides only source authentication and integrity; ESP also provides privacy by encrypting the payload and trailer.'],
        five: [
          'Explain the AH format.',
          '• Diagram with IP header | AH | rest | padding\n• Six fields with sizes and meaning\n• What is authenticated (except mutable fields)\n• Protocol 51, no privacy',
        ],
        ten: [
          'Explain AH and ESP with packet formats and compare them.',
          '1. AH diagram and fields\n2. ESP diagram, six steps, fields\n3. Authenticated vs encrypted regions\n4. Comparison table\n5. Use with transport/tunnel modes\n\nExaminer gives marks for: both formats, ESP steps, the comparison table.',
        ],
      },
      traps: [
        { mistake: 'Saying AH encrypts data', fix: 'AH never encrypts; it only authenticates.' },
        { mistake: 'Swapping protocol numbers', fix: 'AH = 51, ESP = 50.' },
        { mistake: 'Putting the ESP authentication data before the trailer', fix: 'It is appended after the ESP trailer.' },
      ],
      card: [
        'AH: next header, payload length, reserved, SPI, sequence, auth data · protocol 51 · no privacy',
        'ESP steps: trailer → encrypt → header → auth data → append → IP (50)',
        'ESP trailer: padding, pad length, next header',
        'Sequence number = anti-replay; SPI = which SA',
      ],
      quiz: [
        ['AH provides:', ['Privacy only', 'Source authentication and integrity, no privacy', 'Compression', 'Key exchange'], 1, 'Slide 122.'],
        ['ESP IP protocol number is:', ['50', '51', '6', '17'], 0, 'Slide 123.'],
        ['The field that prevents replay is:', ['Next header', 'Sequence number', 'Padding', 'Reserved'], 1, 'Ordering.'],
        ['In ESP, what is encrypted?', ['Only the IP header', 'Payload and ESP trailer', 'Authentication data', 'ESP header'], 1, 'Fig. 18.8.'],
        ['AH payload length is measured in:', ['Bytes', '4-byte multiples', 'Bits', 'Blocks of 64'], 1, 'Slide 120.'],
      ],
    },
    {
      id: 'cns-m19-3',
      title: 'Secure Electronic Transaction (SET) and Dual Signature',
      summary: 'Why SSL is not enough for card payments, SET’s purpose and participants, the nine transaction steps, and the dual signature that links order and payment while keeping each private.',
      minutes: 35,
      brief: [
        'SSL protects against eavesdroppers but not a dishonest merchant or customer',
        'SET goals: confidentiality, integrity of payment and order data, authentication of cardholder and merchant',
        'Entities: cardholder, merchant, issuer, acquirer (with payment gateway), CA',
        'Dual signature = E(KRc, H(H(PI) ‖ H(OI))): merchant never sees card data, bank never sees the order',
      ],
      diagram: {
        title: 'SET dual signature (Fig. 14.9)',
        mermaid: `flowchart LR
  PI["Payment information PI"] --> H1["H (SHA-1)"] --> PIMD["PIMD"]
  OI["Order information OI"] --> H2["H"] --> OIMD["OIMD"]
  PIMD --> CAT["PIMD ‖ OIMD"]
  OIMD --> CAT
  CAT --> H3["H"] --> POMD["POMD"]
  POMD --> E["E with customer's private key KRc (RSA)"]
  E --> DS["Dual signature"]`,
        hook: '"Hash both, join, hash again, sign once." Each side gets its own document plus the OTHER document’s hash.',
      },
      points: `### Why not just SSL? (slides 129–130)
- SSL needs the **customer and merchant to trust each other**.
- The **cardholder** is protected from eavesdroppers but **not from a dishonest merchant** (who sees the card number).
- The **merchant** is not protected from a dishonest customer (invalid card, false refund claims).

### SET purpose (slide 131)
Confidentiality of information · **integrity** of payment instructions and order data · **authentication of both cardholder and merchant**.

### Participants (slides 132–133)
**Cardholder** (customer) · **Merchant** (web server) · **Issuer** (cardholder's bank) · **Acquirer** (merchant's bank) operating a **payment gateway** · **Certification authority** — cardholders and merchants must **register with a CA** before buying or selling.

### SET working — 9 steps (slide 134)
1. Customer browses and decides what to buy.
2. Customer sends **order and payment information**.
3. Merchant forwards the card information to its bank.
4. Merchant's bank checks with the issuer for **authorisation**.
5. Issuer sends authorisation to the merchant's bank.
6. Merchant's bank sends authorisation to the merchant.
7. Merchant completes the order and confirms to the customer.
8. Merchant **captures** the transaction from its bank.
9. Issuer prints the credit-card bill to the customer.

### Dual signature (slide 135)
1. **PIMD = H(PI)**, **OIMD = H(OI)** (SHA-1).
2. **POMD = H(PIMD ‖ OIMD)**.
3. **DS = E(KRc, POMD)** (RSA with the customer's private key).
- **Merchant** gets OI, PIMD, DS → computes H(PIMD ‖ H(OI)) and compares with D(KUc, DS). Sees the order, **not** the card details.
- **Bank** gets PI (encrypted for it), OIMD, DS → computes H(H(PI) ‖ OIMD) and compares. Sees payment, **not** what was bought.
- The link prevents a merchant from pairing this payment with a different order.`,
      extras: [
        table('SSL vs SET (PYQ)', ['Point', 'SSL', 'SET'], [
          ['Purpose', 'General secure channel', 'Card payments specifically'],
          ['Trust', 'Customer must trust merchant', 'Neither needs to trust the other'],
          ['Card number', 'Visible to merchant', 'Hidden from merchant'],
          ['Authentication', 'Usually server only', 'Cardholder and merchant (certificates)'],
          ['Complexity', 'Simple, built into browsers', 'Complex, needs wallet software and CA registration'],
          ['Special feature', '—', 'Dual signature'],
        ]),
      ],
      pyq: [
        { topic: 'SET and dual signature', asked: [
          ['2024', 'Describe how the SET protocol enables e-transactions. Explain its components.'],
          ['2025', 'Elaborate how SET enables e-transactions securely and explain the components involved.'],
          ['2017', 'Who are the participants in SET? Describe the sequence of events for a transaction. Explain the concept of the dual signature.'],
          ['2024', 'Outline the steps involved in Secure Electronic Transaction.'],
        ] },
        { topic: 'SSL/TLS', asked: [
          ['2022', 'Differentiate between SSL and SET.'],
        ] },
      ],
      exam: {
        two: ['What is the purpose of the dual signature in SET?', 'To link the order information and the payment information so that each party can verify the link while the merchant never sees the card details and the bank never sees the order.'],
        five: [
          'Explain the dual signature in SET.',
          '• Diagram PI/OI → PIMD/OIMD → POMD → E(KRc)\n• Formula DS = E(KRc, H(H(PI) ‖ H(OI)))\n• Merchant verification\n• Bank verification',
        ],
        ten: [
          'Explain SET: disadvantages of SSL, participants, working and dual signature.',
          '1. SSL disadvantages\n2. SET purposes\n3. Participants diagram (slide 133)\n4. Nine steps\n5. Dual signature diagram and verification by merchant and bank\n6. SSL vs SET table\n\nExaminer gives marks for: participants, steps, dual-signature diagram and verification.',
        ],
      },
      traps: [
        { mistake: 'Saying the merchant sees the card number in SET', fix: 'PI is encrypted for the bank; the merchant only gets PIMD.' },
        { mistake: 'Signing PI and OI separately', fix: 'One signature over POMD links both.' },
      ],
      card: [
        'SSL weakness: customer and merchant must trust each other',
        'SET: confidentiality, integrity, authenticate both parties',
        'Entities: cardholder, merchant, issuer, acquirer + gateway, CA',
        'DS = E(KRc, H(H(PI) ‖ H(OI)))',
        'Merchant: OI + PIMD; bank: PI + OIMD',
      ],
      quiz: [
        ['In SET, the cardholder’s bank is the:', ['Acquirer', 'Issuer', 'Payment gateway', 'Merchant'], 1, 'Slide 132.'],
        ['The payment gateway is operated by the:', ['Issuer', 'Acquirer', 'Cardholder', 'CA'], 1, 'Slide 132.'],
        ['POMD =', ['H(PI)', 'H(OI)', 'H(PIMD ‖ OIMD)', 'E(KRc, PI)'], 2, 'Fig. 14.9.'],
        ['The dual signature is created with:', ['Merchant’s private key', 'Customer’s private key', 'Bank’s public key', 'Session key'], 1, 'KRc.'],
        ['The merchant receives:', ['PI and OIMD', 'OI and PIMD', 'Only PI', 'Only DS'], 1, 'Sees order, not payment.'],
      ],
    },
  ],
  [
    ['IPSec is transparent to applications because it works at the:', ['Application layer', 'Network layer', 'Physical layer', 'Presentation layer'], 1, 'Fig. 18.1.', 'easy'],
    ['Tunnel mode protects:', ['Only the payload', 'The entire original IP packet', 'Only the IP header', 'The MAC address'], 1, 'Slide 117.', 'easy'],
    ['In transport mode the IPSec layer sits:', ['Below the data link layer', 'Between transport and network layers', 'Above the application layer', 'Inside TCP'], 1, 'Fig. 18.6.', 'medium'],
    ['AH IP protocol number:', ['50', '51', '6', '17'], 1, 'AH.', 'medium'],
    ['AH does NOT provide:', ['Integrity', 'Source authentication', 'Privacy', 'Anti-replay'], 2, 'Slide 122.', 'easy'],
    ['The ESP trailer contains:', ['SPI and sequence number', 'Padding, pad length and next header', 'Only authentication data', 'The new IP header'], 1, 'Fig. 18.8.', 'medium'],
    ['ESP step 2 is:', ['Add header', 'Encrypt payload and trailer', 'Compute MAC', 'Add IP header'], 1, 'Slide 123.', 'medium'],
    ['AH authentication data covers:', ['Only the payload', 'The whole IP datagram except fields that change in transit', 'Nothing', 'Only the TTL'], 1, 'Slide 121.', 'hard'],
    ['SPI identifies:', ['The router', 'The security association', 'The user', 'The port'], 1, 'Virtual circuit.', 'easy'],
    ['Key management for IPSec SAs uses:', ['IKE (ISAKMP/Oakley)', 'Kerberos', 'PGP', 'Radix-64'], 0, 'IKE.', 'medium'],
    ['A disadvantage of SSL for card payments is:', ['It is too slow', 'The cardholder is not protected from a dishonest merchant', 'It has no encryption', 'It needs IPSec'], 1, 'Slide 130.', 'easy'],
    ['Before trading with SET, cardholders and merchants must:', ['Install a firewall', 'Register with a CA', 'Use PGP', 'Disable SSL'], 1, 'Slide 132.', 'easy'],
    ['In SET, step 4 is:', ['Customer browses', 'Merchant’s bank checks with the issuer for authorisation', 'Issuer prints the bill', 'Merchant captures'], 1, 'Slide 134.', 'medium'],
    ['The bank verifies the dual signature using:', ['OI and PIMD', 'PI and OIMD', 'Only DS', 'The merchant’s key'], 1, 'Bank side.', 'hard'],
    ['The dual-signature hash function in SET is:', ['MD5', 'SHA-1', 'SHA-512', 'Whirlpool'], 1, 'Fig. 14.9.', 'medium'],
    ['The main benefit of the dual signature is:', ['Faster payments', 'Linking order and payment while keeping each private', 'No CA needed', 'Compression'], 1, 'Purpose.', 'easy'],
    ['IPSec tunnel between proxies P1 and P2 shows in clear:', ['A ↔ B addresses', 'P1 ↔ P2 external header', 'The payload', 'The passwords'], 1, 'Slide 128.', 'medium'],
    ['IPSec benefit:', ['Requires changing every application', 'Transparent to users and applications', 'Only protects e-mail', 'Replaces firewalls'], 1, 'Benefit list.', 'easy'],
  ]
);
