// Module 16 — Firewalls & Intrusion Detection (Term 3, slides 45–57 and 136–143)
import { cnsModule } from './helpers';
import { table } from '../nineBlocks';

export const module16 = cnsModule(
  16,
  'Firewalls & Intrusion Detection',
  'What a firewall does and cannot do, packet filters, stateful inspection, application-level and circuit-level gateways, bastion hosts, DMZ and multi-homed designs, then IDS: components, approaches and firewall vs IPS vs IDS.',
  [
    {
      id: 'cns-m16-1',
      title: 'Firewall: Concept, Functions and Limitations',
      summary: 'A firewall is a choke point between a trusted and an untrusted network. Learn what it does, its design goals and the nine things it cannot do.',
      minutes: 25,
      brief: [
        'Hardware or software at the network gateway enforcing a security policy between networks',
        'Choke point: all traffic passes through; only authorised traffic is allowed',
        'Functions: block scanning, control traffic, authenticate users, filter packets/services, log, NAT, stop malware, VPN (IPSec)',
        'Cannot stop: backdoors, insiders, bad design, social engineering, password misuse, attacks via allowed ports, dial-up bypass',
      ],
      diagram: {
        title: 'Firewall as a choke point',
        mermaid: `flowchart LR
  IN["Internal (protected) network<br/>e.g. enterprise LAN"] <--> FW["FIREWALL<br/>policy: allow / deny<br/>log · NAT · VPN"]
  FW <--> EX["External (untrusted) network<br/>e.g. Internet"]`,
        hook: '"One gate, checked both ways." Every packet in or out passes the firewall, which applies one policy and logs it.',
      },
      points: `### Definition (slide 45)
A **firewall** is a hardware device or software program at the **network gateway** that allows secure communication between networks according to a **security policy**; it is a line of defence for the internal network against the external one.

### What a firewall does (slides 45–47)
1. Prevents **network scanning**.
2. **Controls traffic** — examines every packet against the rule set.
3. Performs **user authentication**.
4. **Filters** packets, services and protocols (inbound **and** outbound).
5. **Logs** traffic; raises **alarms** on hostile entry attempts.
6. Performs **NAT** (hides internal addresses).
7. Helps prevent **malware** attacks.
8. Can implement **VPNs** using IPSec.

### Design goals (PYQ)
1. **All traffic** from inside to outside and vice versa must pass through the firewall.
2. **Only authorised traffic** (defined by the local security policy) may pass.
3. The firewall itself must be **immune to penetration** (hardened OS).

### Limitations (slide 48)
Does not stop **backdoor** attacks · **insider** attacks · flaws from faulty **network design/configuration** · it is **not** an antivirus · **social engineering** · **password misuse** · attacks from **higher protocol layers** · attacks through **common allowed ports/applications** · **dial-up** connections that bypass it.`,
      pyq: [
        { topic: 'Firewalls', asked: [
          ['2025', 'What is a firewall and why is it needed? Differentiate the types briefly and explain the working principle.'],
          ['2024', 'Present a complete picture of firewalls: types, configuration issues and limitations.'],
          ['2024', 'Indicate the design goals of firewalls.'],
          ['2024', 'Explain the firewall and its usage.'],
          ['2025', 'Briefly discuss the work flow of a firewall with a suitable diagram.'],
          ['2022', 'Explain the importance of a firewall in network security. Compare all the types of firewall.'],
        ] },
      ],
      exam: {
        two: ['State the design goals of a firewall.', 'All traffic between inside and outside must pass through it; only traffic authorised by the security policy may pass; the firewall itself must be immune to penetration.'],
        five: [
          'List the functions and limitations of a firewall.',
          '• Choke-point diagram\n• 7–8 functions\n• 6+ limitations (insider, backdoor, social engineering, allowed ports, dial-up, not antivirus)',
        ],
        ten: [
          'What is a firewall? Explain its functions, types and limitations.',
          '1. Definition and diagram\n2. Design goals\n3. Functions list\n4. Types (packet filter, stateful, application gateway, circuit gateway) — next lessons\n5. Limitations\n6. Placement (DMZ)\n\nExaminer gives marks for: definition, design goals, all four types, limitations.',
        ],
      },
      traps: [
        { mistake: 'Saying a firewall stops insider attacks', fix: 'Insiders are already behind it.' },
        { mistake: 'Calling a firewall an antivirus', fix: 'It filters traffic; it does not scan files for malware signatures (except some next-gen features).' },
      ],
      card: [
        'Firewall = choke point at the gateway enforcing a policy',
        'Goals: all traffic through it, only authorised traffic, itself immune',
        'Functions: filter, log, alarm, authenticate, NAT, VPN, block scanning',
        'Cannot stop: insiders, backdoors, social engineering, password misuse, allowed ports, dial-up',
      ],
      quiz: [
        ['A firewall is described as a:', ['Choke point', 'Hash function', 'Certificate', 'Session key'], 0, 'Slide 46.'],
        ['Which is a firewall limitation?', ['Cannot log', 'Cannot stop insider attacks', 'Cannot filter packets', 'Cannot do NAT'], 1, 'Slide 48.'],
        ['NAT in a firewall:', ['Encrypts mail', 'Hides internal IP addresses', 'Signs certificates', 'Compresses data'], 1, 'Slide 45.'],
        ['A firewall filters traffic:', ['Inbound only', 'Outbound only', 'Both inbound and outbound', 'Neither'], 2, 'Slide 47.'],
        ['Firewalls can implement VPNs using:', ['PGP', 'IPSec', 'Radix-64', 'RC4'], 1, 'Slide 46.'],
      ],
    },
    {
      id: 'cns-m16-2',
      title: 'Packet-Filtering and Stateful Inspection Firewalls',
      summary: 'Filtering rules on IP addresses, ports and interfaces — read the slide’s rule table — and how stateful inspection fixes the high-port problem.',
      minutes: 30,
      brief: [
        'Packet filter: rules on source/destination IP, ports, protocol, interface → forward or discard',
        'Fast and transparent, but no application awareness and vulnerable to IP spoofing',
        'Problem: clients use high ports (1024–65535) → a simple filter must leave them all open',
        'Stateful inspection keeps a directory of outbound TCP connections and only allows matching return traffic',
      ],
      diagram: {
        title: 'Packet filter between the Internet and the site (slide 50)',
        mermaid: `flowchart LR
  NET["Internet"] -->|"interface 1"| PF["Packet filter firewall"]
  PF -->|"interface 2"| SITE["Site LAN"]
  PF --> R["Rules (packets to block):<br/>1: from 131.34.0.0 — any<br/>1: to port 23 (Telnet)<br/>1: to host 194.78.20.8<br/>2: to port 80 (HTTP out)"]`,
        hook: '"Look at the envelope, not the letter." Packet filters read headers only (IP, port, interface) and never the content.',
      },
      points: `### Packet filter (slides 49–50)
1. A **packet-filtering router** applies rules to every incoming and outgoing IP packet.
2. Rules use header fields: **source IP, destination IP, source port, destination port, protocol, interface**.
3. Default policy: **discard** (what is not allowed is blocked) or **forward**.

### Reading the slide's rule table (packets that are blocked)
| Interface | Source IP | Src port | Dest IP | Dest port | Meaning |
|---|---|---|---|---|---|
| 1 | 131.34.0.0 | * | * | * | Block everything **from network 131.34.0.0** |
| 1 | * | * | * | 23 | Block incoming **Telnet** |
| 1 | * | * | 194.78.20.8 | * | Block all traffic **to host 194.78.20.8** |
| 2 | * | * | * | 80 | Block outgoing **HTTP** (staff cannot browse the web) |

### Strengths and weaknesses
- ✔ Simple, fast, transparent to users, cheap.
- ✘ No application-level checks, little logging, **IP spoofing**, fragmentation tricks, rules get complex.

### Stateful inspection (slide 55)
1. A TCP client uses a **high port (1024–65535)**; the server uses a **well-known port (< 1024)**.
2. A simple filter must allow inbound traffic to **all high ports** — a big hole.
3. Stateful inspection records **each outbound TCP connection** (IPs, ports, state) in a **directory**.
4. It allows inbound high-port traffic **only if it matches** an entry.`,
      pyq: [
        { topic: 'Firewalls', asked: [
          ['2025', 'What does a packet-filtering firewall do?'],
          ['2021', 'Discuss technical details of firewalls and describe any three types with neat diagrams.'],
          ['2025', 'Make use of the firewall concept to explain the various types of firewalls.'],
          ['2024', 'Discuss the different types of firewalls.'],
        ] },
      ],
      exam: {
        two: ['What is stateful inspection?', 'A packet filter that keeps a table of outbound TCP connections and only lets inbound packets to high-numbered ports through if they belong to one of those connections.'],
        five: [
          'Explain a packet-filtering firewall with a rule table.',
          '• Diagram (router between Internet and LAN)\n• Header fields used\n• Rule table with meaning of each row\n• Strengths and weaknesses',
        ],
        ten: [
          'Explain packet-filtering and stateful inspection firewalls.',
          '1. Packet filter definition and diagram\n2. Rule table example (slide 50) explained\n3. Advantages and attacks (IP spoofing, fragmentation)\n4. High-port problem\n5. Stateful inspection directory\n6. Comparison table\n\nExaminer gives marks for: rule-table reading, the high-port problem, the stateful fix.',
        ],
      },
      traps: [
        { mistake: 'Saying a packet filter inspects e-mail content', fix: 'It only reads headers; content inspection is the application gateway.' },
        { mistake: 'Reading the slide table as "allowed" packets', fix: 'In Forouzan’s figure these rows are the packets that are blocked.' },
      ],
      card: [
        'Packet filter: IP, ports, protocol, interface → forward/discard',
        'Slide rules: block 131.34.0.0, Telnet 23 in, host 194.78.20.8, HTTP 80 out',
        'Fast but no content check; IP spoofing',
        'Stateful: directory of outbound TCP connections; allow matching returns only',
      ],
      quiz: [
        ['A packet filter makes decisions using:', ['Packet headers', 'E-mail text', 'User passwords', 'File hashes'], 0, 'Slide 49.'],
        ['Port 23 in the slide table refers to:', ['HTTP', 'Telnet', 'FTP', 'SMTP'], 1, 'Telnet.'],
        ['Stateful inspection allows inbound high-port packets when:', ['Always', 'They match a recorded outbound connection', 'They come from port 80', 'Never'], 1, 'Slide 55.'],
        ['A weakness of packet filters is:', ['Too slow', 'Vulnerable to IP address spoofing', 'Needs a proxy', 'Cannot see ports'], 1, 'Headers can be forged.'],
        ['Client TCP ports usually lie in:', ['0–1023', '1024–65535', '80 only', '23 only'], 1, 'Slide 55.'],
      ],
    },
    {
      id: 'cns-m16-3',
      title: 'Application-Level and Circuit-Level Gateways; Firewall Placement',
      summary: 'Proxy firewalls that understand Telnet/FTP/SMTP/HTTP, circuit relays with two TCP connections, and bastion hosts, screened subnets (DMZ) and multi-homed firewalls.',
      minutes: 30,
      brief: [
        'Application gateway (proxy): user talks to the gateway, which authenticates and relays application data — secure but high overhead',
        'Circuit-level gateway: sets up two TCP connections and relays segments without examining content (e.g. SOCKS)',
        'Bastion host: hardened system that runs the application gateway between two networks',
        'Screened subnet / DMZ: zone for public servers (web, mail, DNS) between external and internal firewalls',
      ],
      diagram: {
        title: 'DMZ with external and internal firewalls (slide 57)',
        mermaid: `flowchart TB
  I["Internet"] --> BR["Boundary router"]
  BR --> EF["External firewall"]
  EF --> DMZ["Internal DMZ network:<br/>web server · e-mail server · DNS server"]
  DMZ --> IF["Internal firewall"]
  IF --> LAN["Internal protected network:<br/>application & database servers · workstations"]`,
        hook: '"Public in the middle, private at the back." DMZ servers face the Internet; the internal firewall guards the real crown jewels.',
      },
      points: `### Application-level gateway (proxy) (slides 51–52)
1. User connects to the gateway with an application (Telnet, FTP, SMTP, HTTP).
2. Gateway asks for the **remote host** and **user ID + authentication**.
3. It then contacts the remote application and **relays** the application data.
4. ✔ Can inspect content, log fully, support only chosen features.
5. ✘ **Additional processing overhead** on every connection; one proxy per application.

### Circuit-level gateway (slides 53–54)
1. Stand-alone or a function of an application gateway.
2. **Does not allow an end-to-end TCP connection**: it sets up **two** connections — inside host ↔ gateway and gateway ↔ outside host.
3. Then **relays TCP segments without examining their contents**; security = deciding which connections to allow.
4. Typical use: trusted inside users going out (e.g. **SOCKS**).

### Comparison
| | Packet filter | Stateful | Circuit gateway | Application gateway |
|---|---|---|---|---|
| Layer | Network | Network + transport state | Session/transport | Application |
| Content inspection | No | No | No | Yes |
| Speed | Fastest | Fast | Medium | Slowest |
| User authentication | No | No | Possible | Yes |

### Location (slide 56)
- **Bastion host** — a hardened system, critical strong point, placed between networks, runs the **application-level gateway** (minimal OS, few services, audit logging).
- **Screened subnet / DMZ** — extra zone holding hosts that offer **public services**; the Internet reaches the DMZ but not the internal network.
- **Multi-homed firewall** — **three (or more) interfaces** (Internet, DMZ, LAN) to subdivide the system by security needs.`,
      pyq: [
        { topic: 'Firewalls', asked: [
          ['2021', 'Elucidate different types of firewalls and their configuration.'],
          ['2017', 'Explain the significance of a firewall and discuss the possible firewall configurations.'],
          ['2025', 'List the design goals for a firewall.'],
          ['2024', 'How do firewalls complement other security measures against intrusions?'],
        ] },
      ],
      exam: {
        two: ['What is a bastion host?', 'A hardened computer that is a critical strong point in the network’s security, usually running the application-level gateway between two networks, with a minimal, audited set of services.'],
        five: [
          'Differentiate application-level and circuit-level gateways.',
          '• Diagrams of both\n• Proxy relays application data after authentication; circuit gateway relays TCP segments over two connections without inspection\n• Overhead vs flexibility\n• Examples (HTTP proxy, SOCKS)',
        ],
        ten: [
          'Explain the types of firewalls and the common firewall configurations.',
          '1. Packet filter, stateful, application gateway, circuit gateway with diagrams\n2. Comparison table\n3. Bastion host, screened subnet/DMZ, multi-homed\n4. DMZ diagram (external + internal firewalls)\n\nExaminer gives marks for: four types with diagrams, the DMZ configuration.',
        ],
      },
      traps: [
        { mistake: 'Saying the circuit-level gateway inspects content', fix: 'It relays segments without examining contents.' },
        { mistake: 'Putting the database server in the DMZ', fix: 'DMZ holds public servers; databases stay on the internal network.' },
      ],
      card: [
        'Application gateway (proxy): authenticates, relays app data, inspects content — overhead',
        'Circuit gateway: two TCP connections, relays without inspection (SOCKS)',
        'Bastion host = hardened gateway system',
        'DMZ: web/mail/DNS between external and internal firewalls',
        'Multi-homed: 3+ interfaces',
      ],
      quiz: [
        ['A proxy server is another name for:', ['Packet filter', 'Application-level gateway', 'Circuit gateway', 'IDS'], 1, 'Slide 51.'],
        ['A circuit-level gateway:', ['Allows end-to-end TCP connections', 'Sets up two TCP connections and relays segments', 'Inspects every e-mail', 'Encrypts traffic'], 1, 'Slide 53.'],
        ['Which server belongs in the DMZ?', ['Payroll database', 'Public web server', 'HR workstation', 'Domain controller'], 1, 'Public services.'],
        ['The main disadvantage of an application gateway is:', ['No logging', 'Processing overhead per connection', 'Cannot authenticate', 'Uses IP only'], 1, 'Slide 51.'],
        ['A multi-homed firewall has:', ['One interface', 'Three or more interfaces', 'No interfaces', 'Only wireless'], 1, 'Slide 56.'],
      ],
    },
    {
      id: 'cns-m16-4',
      title: 'Intrusion Detection Systems (IDS)',
      summary: 'Intruders, IDS components and working, statistical vs rule-based detection, host vs network IDS, and the firewall vs IPS vs IDS comparison.',
      minutes: 35,
      brief: [
        'IDS inspects inbound and outbound traffic for suspicious patterns and alerts the administrator',
        'Components: sensors → analysers → administrator interface',
        'Statistical anomaly (threshold, profile-based) vs rule-based (anomaly rules, penetration identification)',
        'Firewall blocks by rules (first line); IPS blocks attacks inline; IDS only detects and alerts',
      ],
      diagram: {
        title: 'How an IDS works',
        mermaid: `flowchart LR
  T["Traffic (after firewall)"] --> S["Sensors collect traffic & user activity"]
  S --> A["Analyser: compare with signature database<br/>and stateful protocol analysis"]
  A -->|"match"| AL["Alert to admin interface<br/>log · drop packet · cut connection"]
  A -->|"no match"| OK["Pass to LAN"]`,
        hook: '"Sense, analyse, alert." A firewall is the gate guard; an IDS is the CCTV that raises the alarm.',
      },
      points: `### Intruders (asked as "three classes")
1. **Masquerader** — outsider using a legitimate user's account.
2. **Misfeasor** — legitimate insider misusing privileges or accessing what they shouldn't.
3. **Clandestine user** — seizes supervisory control to evade auditing.

### IDS (slides 136–138)
1. A **network security appliance** that inspects all inbound and outbound traffic for patterns that indicate a breach, and **alerts** the administrator.
2. Checks traffic against **signatures** of known intrusions.
3. Components: **sensors** (collect data), **analysers** (decide), **administrator interface** (alerts, control).
4. Types: **host-based (HIDS)** — audit records on one machine; **network-based (NIDS)** — monitors traffic on a segment.

### Why detection matters (slide 140)
- Quick detection → intruder identified and ejected **before damage**.
- Sooner detection → **less damage**.
- Collected information → **strengthens prevention**.
- The intruder and user behaviour profiles **overlap** (slide 141) → trade-off between **false positives** and **false negatives**.

### Approaches (slides 142–143)
**Statistical anomaly detection** — learn normal behaviour of legitimate users over time, flag deviations.
- **Threshold detection** — counts of events (e.g. failed logins) above a user-independent threshold.
- **Profile-based** — a profile per user; detect changes in individual behaviour.

**Rule-based detection** — rules that decide a behaviour is an intruder's.
- **Anomaly detection** — rules for deviation from previous usage patterns.
- **Penetration identification** — expert-system rules for **known penetrations** and known weaknesses (signatures).

### Audit records (PYQ)
Native audit records (OS accounting) and **detection-specific** audit records: subject, action, object, exception condition, resource usage, timestamp.`,
      extras: [
        table('Firewall vs IPS vs IDS (slide 139)', ['Parameter', 'Firewall', 'IPS', 'IDS'], [
          ['Philosophy', 'Filters traffic by predetermined rules', 'Inspects, detects and actively stops attacks', 'Monitors and alerts on malicious activity'],
          ['Works on', 'IP addresses and ports', 'Real-time patterns/signatures, then prevents', 'Real-time patterns/signatures, then alerts'],
          ['Placement', 'Inline at the perimeter (1st line)', 'Inline, after the firewall', 'Non-inline (port span / tap), after the firewall'],
          ['Traffic patterns', 'Not analysed', 'Analysed', 'Analysed'],
          ['On detection', 'Blocks', 'Prevents/blocks', 'Alerts / alarms'],
          ['Terms', 'Stateful filtering, permit/block', 'Anomaly, signature, zero-day, blocking', 'Anomaly, signature, zero-day, monitoring, alarm'],
        ]),
      ],
      pyq: [
        { topic: 'Intrusion detection / intruders', asked: [
          ['2024', 'Explain the working of an intrusion detection system and its types.'],
          ['2023', 'Explain the Intrusion Detection System in detail with a suitable diagram.'],
          ['2024', 'List the three classes of intruders.'],
          ['2024', 'Write three benefits of intrusion detection. Elucidate how statistical anomaly detection works.'],
          ['2021', 'Why is having an intrusion detection system essential for network security?'],
          ['2025', 'What is intrusion? Write the techniques to detect intrusion in a network.'],
          ['2024', 'Elaborate audit records in detail.'],
        ] },
      ],
      exam: {
        two: ['List the three classes of intruders.', 'Masquerader (outsider using a legitimate account), misfeasor (insider misusing access) and clandestine user (seizes supervisory control to evade auditing).'],
        five: [
          'Differentiate statistical anomaly and rule-based intrusion detection.',
          '• Statistical: normal-behaviour profiles; threshold vs profile-based\n• Rule-based: anomaly rules vs penetration identification (signatures)\n• Strengths: statistical finds new attacks; rule-based precise for known ones\n• False positives/negatives curve',
        ],
        ten: [
          'Explain IDS in detail with a diagram and compare firewall, IPS and IDS.',
          '1. Definition, intruder classes\n2. Components and working diagram\n3. HIDS vs NIDS\n4. Statistical and rule-based approaches with sub-types\n5. Overlap curve, false positives/negatives\n6. Firewall vs IPS vs IDS table\n\nExaminer gives marks for: diagram, both approaches, the comparison table.',
        ],
      },
      traps: [
        { mistake: 'Saying an IDS blocks traffic', fix: 'An IDS detects and alerts; an IPS blocks.' },
        { mistake: 'Placing the IDS before the firewall', fix: 'Both IPS and IDS are placed after the firewall.' },
      ],
      card: [
        'Intruders: masquerader, misfeasor, clandestine user',
        'IDS: sensors → analysers → admin interface; HIDS vs NIDS',
        'Statistical: threshold, profile · rule-based: anomaly, penetration identification',
        'Firewall blocks by rules · IPS blocks attacks inline · IDS alerts (non-inline)',
        'Overlap → false positives vs false negatives',
      ],
      quiz: [
        ['IDS components are:', ['Sensors, analysers, admin interface', 'Keys, tickets, realms', 'AH, ESP, SA', 'S-boxes'], 0, 'Slide 137.'],
        ['An insider misusing privileges is a:', ['Masquerader', 'Misfeasor', 'Clandestine user', 'Zombie'], 1, 'Definition.'],
        ['Profile-based detection belongs to:', ['Rule-based detection', 'Statistical anomaly detection', 'Packet filtering', 'Kerberos'], 1, 'Slide 142.'],
        ['Which device actively blocks detected attacks inline?', ['IDS', 'IPS', 'Hub', 'CA'], 1, 'Slide 139.'],
        ['Penetration identification uses:', ['Rules for known penetrations and weaknesses', 'Random sampling', 'Thresholds only', 'Certificates'], 0, 'Slide 143.'],
      ],
    },
  ],
  [
    ['The first line of defence placed at the network perimeter is the:', ['IDS', 'Firewall', 'Antivirus', 'IPS'], 1, 'Slide 139.', 'easy'],
    ['Which is NOT a firewall design goal?', ['All traffic passes through it', 'Only authorised traffic passes', 'It is immune to penetration', 'It scans every file for viruses'], 3, 'Not an antivirus.', 'easy'],
    ['The slide table blocks outgoing traffic to port 80 on interface 2. This stops:', ['Incoming Telnet', 'Employees browsing the web', 'DNS', 'E-mail'], 1, 'HTTP out.', 'medium'],
    ['Traffic from network 131.34.0.0 is:', ['Allowed', 'Blocked', 'Logged only', 'Encrypted'], 1, 'Rule 1.', 'medium'],
    ['Stateful inspection improves packet filtering by:', ['Inspecting e-mail content', 'Tracking outbound TCP connections', 'Encrypting traffic', 'Using RSA'], 1, 'Directory.', 'easy'],
    ['An application-level gateway can:', ['Only read IP headers', 'Authenticate users and inspect application data', 'Not log', 'Not relay'], 1, 'Proxy.', 'easy'],
    ['SOCKS is an example of a:', ['Packet filter', 'Circuit-level gateway', 'IDS', 'CA'], 1, 'Circuit relay.', 'medium'],
    ['A bastion host typically runs:', ['A database', 'The application-level gateway', 'Workstations', 'A DMZ printer'], 1, 'Slide 56.', 'medium'],
    ['DMZ stands for and contains:', ['Data Management Zone — databases', 'Demilitarised zone — public servers', 'Dual Mode Zone — routers', 'Direct Mail Zone — e-mail only'], 1, 'Screened subnet.', 'easy'],
    ['A firewall cannot protect against:', ['Port scanning', 'Social engineering', 'Unauthorised inbound traffic', 'Outbound filtering'], 1, 'Slide 48.', 'easy'],
    ['Threshold detection sets limits that are:', ['Per user', 'Independent of user', 'Random', 'Based on signatures'], 1, 'Slide 142.', 'medium'],
    ['An IDS is usually connected:', ['Inline at the perimeter', 'Non-inline via port span or tap, after the firewall', 'Before the router', 'On the Internet'], 1, 'Slide 139.', 'medium'],
    ['The overlap of intruder and user behaviour profiles causes:', ['Faster detection', 'False positives and false negatives', 'No alerts', 'Encryption'], 1, 'Slide 141.', 'medium'],
    ['A clandestine user:', ['Uses a stolen account', 'Seizes supervisory control to evade auditing', 'Misuses own privileges', 'Writes viruses'], 1, 'Definition.', 'hard'],
    ['Which firewall type is fastest?', ['Application gateway', 'Circuit gateway', 'Packet filter', 'Proxy'], 2, 'Header checks only.', 'easy'],
    ['An IDS benefit is that:', ['It replaces the firewall', 'Faster detection limits damage and improves prevention', 'It encrypts data', 'It signs mail'], 1, 'Slide 140.', 'easy'],
    ['Network-based IDS monitors:', ['One host’s audit logs', 'Traffic on a network segment', 'Only e-mail', 'Only passwords'], 1, 'NIDS.', 'medium'],
    ['A firewall with interfaces to the Internet, DMZ and LAN is:', ['Single-homed', 'Multi-homed', 'Bastion', 'Circuit'], 1, 'Slide 56.', 'easy'],
  ]
);
