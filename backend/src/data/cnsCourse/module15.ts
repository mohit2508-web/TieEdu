// Module 15 — Malicious Software (Term 3, slides 32–44)
import { cnsModule } from './helpers';
import { table } from '../nineBlocks';

export const module15 = cnsModule(
  15,
  'Malicious Software',
  'The malware taxonomy, trapdoors, logic bombs, Trojan horses and zombies; how viruses work, their phases and types, e-mail viruses and antivirus approaches; worms, Melissa vs ILOVEYOU and Stuxnet.',
  [
    {
      id: 'cns-m15-1',
      title: 'Malware Taxonomy: Trapdoors, Logic Bombs, Trojan Horses, Zombies',
      summary: 'Programs that need a host vs independent programs, and which ones replicate — with each threat defined in exam language.',
      minutes: 25,
      brief: [
        'Needs a host program: trapdoor, logic bomb, Trojan horse, virus',
        'Independent: worm, zombie',
        'Replicating: virus, worm (and zombie in the slide tree)',
        'Trapdoor = secret entry; logic bomb = condition-triggered damage; Trojan = useful-looking program with hidden effect; zombie = hijacked machine for DDoS',
      ],
      diagram: {
        title: 'Malicious programs (taxonomy)',
        mermaid: `flowchart TB
  M["Malicious programs"] --> H["Need host program"]
  M --> I["Independent"]
  H --> T1["Trapdoors"]
  H --> T2["Logic bombs"]
  H --> T3["Trojan horses"]
  H --> T4["Viruses"]
  I --> T5["Worm"]
  I --> T6["Zombie"]
  T4 -.-> R["Replicate"]
  T5 -.-> R
  T6 -.-> R`,
        hook: '"Host family: Trap, Bomb, Horse, Virus. Independent: Worm, Zombie." Replicators: the last three.',
      },
      points: `### Trapdoor (backdoor)
1. **Secret entry point** into a program that bypasses normal security.
2. Commonly left by **developers** for testing/debugging.
3. Dangerous when left in **production** code. Defence: good development practice, code review, updates.

### Logic bomb
1. One of the **oldest** malware types; **code embedded in a legitimate program**.
2. **Activates when a condition is met**: presence/absence of a file, a date/time, a particular user (e.g. an employee's name removed from payroll).
3. When triggered: modifies/deletes files or disks, halts the machine.

### Trojan horse
1. Program with a **useful or attractive** appearance (game, ZIP tool) and **hidden side-effects**.
2. Lets the attacker **indirectly** do things they could not do directly (e.g. change file permissions as the victim).
3. Often used to **install a backdoor**, **spread a virus/worm** or **destroy data**. Named after the wooden horse of Troy.

### Zombie (bot)
1. Program that **secretly takes over** a networked computer.
2. Uses it to **launch attacks indirectly** — typically **DDoS**; many zombies = a **botnet**.

### Other terms (2-mark PYQs)
- **Spyware** — secretly collects user data. **Keylogger** — records keystrokes (passwords).
- **Spammer program** — sends bulk unsolicited e-mail. **Rootkit** — hides the attacker's presence.`,
      pyq: [
        { topic: 'Malware: virus, worm, Trojan', asked: [
          ['2022', 'Describe the terms worms, virus, Trojan and spyware.'],
          ['2020', 'Discuss briefly malicious software.'],
          ['2024', 'The internal code of software that sets off a malicious function when conditions are met is called ____.'],
          ['2021', 'Write short notes on spammers and key loggers.'],
          ['2024', 'Explain the different malicious software and suggest measures to overcome them.'],
        ] },
      ],
      exam: {
        two: ['What is a logic bomb?', 'Code embedded in a legitimate program that stays inactive until a condition is met (a date, a file, a user) and then damages the system, e.g. deletes files.'],
        five: [
          'Explain trapdoor, logic bomb, Trojan horse and zombie.',
          '• Taxonomy diagram\n• One definition + example + defence for each\n• Note which need a host and which replicate',
        ],
        ten: [
          'Classify malicious programs and explain each type.',
          '1. Taxonomy diagram (host vs independent, replicate)\n2. Trapdoor, logic bomb, Trojan horse, virus, worm, zombie\n3. Examples (Melissa, ILOVEYOU, Stuxnet, botnets)\n4. Countermeasures table\n\nExaminer gives marks for: the taxonomy diagram, all six types, countermeasures.',
        ],
      },
      traps: [
        { mistake: 'Saying a Trojan horse replicates', fix: 'Trojans do not copy themselves; viruses and worms do.' },
        { mistake: 'Calling a worm a host-dependent program', fix: 'A worm is independent and spreads across networks on its own.' },
      ],
      card: [
        'Host: trapdoor, logic bomb, Trojan, virus · independent: worm, zombie',
        'Trapdoor = secret entry · logic bomb = condition-triggered',
        'Trojan = attractive program + hidden effect · zombie = bot for DDoS',
        'Spyware, keylogger, spammer, rootkit',
      ],
      quiz: [
        ['Code that triggers on a particular date is a:', ['Trojan horse', 'Logic bomb', 'Worm', 'Zombie'], 1, 'Condition-triggered.'],
        ['Which is independent of a host program?', ['Virus', 'Trojan horse', 'Worm', 'Trapdoor'], 2, 'Taxonomy.'],
        ['A secret entry point left by a developer is a:', ['Trapdoor', 'Logic bomb', 'Zombie', 'Keylogger'], 0, 'Backdoor.'],
        ['Zombies are most often used for:', ['DDoS attacks', 'Encryption', 'Compression', 'Patching'], 0, 'Botnets.'],
        ['A free game that secretly installs a backdoor is a:', ['Worm', 'Trojan horse', 'Logic bomb', 'Polymorphic virus'], 1, 'Attractive + hidden effect.'],
      ],
    },
    {
      id: 'cns-m15-2',
      title: 'Viruses: How They Work, Phases, Types and Antivirus',
      summary: 'Infection by modifying programs, the four phases of a virus, parasitic, memory-resident, boot-sector, stealth, polymorphic and e-mail viruses, and antivirus approaches.',
      minutes: 35,
      brief: [
        'Virus = software that infects other programs by modifying them to include a copy of itself',
        'Prepended or appended; the infected program runs the virus code first, then the original',
        'Phases: dormant → propagation → triggering → execution',
        'Types: parasitic, memory-resident, boot sector, stealth, polymorphic (+ macro, metamorphic); e-mail viruses (Melissa)',
      ],
      diagram: {
        title: 'Lifetime of a virus',
        mermaid: `flowchart LR
  D["Dormant<br/>idle, waiting"] --> P["Propagation<br/>copies itself into<br/>other programs/disks"]
  P --> T["Triggering<br/>condition met<br/>(date, count, event)"]
  T --> E["Execution<br/>payload runs<br/>(message or damage)"]`,
        hook: '"Sleep, Spread, Spark, Strike" — dormant, propagation, triggering, execution.',
      },
      points: `### How a virus works (slide 38)
1. **Infects** other programs by modifying them; the modification includes a **copy of the virus**.
2. Can be **prepended or appended** to an executable.
3. When the infected program runs, it **first executes the virus code**, then the original code.
4. The payload may be a **logic bomb** that fires only under certain conditions.
5. If infection is fast, the user notices nothing.

### Four phases (PYQ)
1. **Dormant** — idle, waiting for an event (not all viruses have it).
2. **Propagation** — places copies into other programs or system areas.
3. **Triggering** — activated by a date, count or event.
4. **Execution** — performs its function (harmless message or destruction).

### Types (slides 39–40)
1. **Parasitic** — most common; attaches to executable files and spreads when they run.
2. **Memory-resident** — lodges in main memory; infects **every program that executes**.
3. **Boot sector** — infects the **master boot record**; spreads when the system boots from the infected disk.
4. **Stealth** — designed to **hide from antivirus**, e.g. compression to hide the size increase.
5. **Polymorphic** — **mutates with every infection** (superfluous instructions, reordered independent instructions, different encryption key) → no fixed signature.
6. Also: **macro virus** (Word/Excel macros), **metamorphic** (rewrites its whole code).

### E-mail virus (slide 41)
- **Melissa** used a Word **macro** in an attachment; opening it ran the macro, which mailed itself to everyone in the address book.
- Later versions activate merely by **opening the e-mail**.
- Fix: security built into Internet utilities and applications.

### Antivirus approaches
1. **Detection, identification, removal**.
2. Generations: **simple scanners** (signatures) → **heuristic scanners** → **activity traps** (behaviour) → **full-featured** suites.
3. **Generic decryption (GD)** (PYQ): runs suspicious code in a **CPU emulator** so a polymorphic virus decrypts itself and the scanner sees its body.
4. Behaviour-blocking software, digital immune system.`,
      pyq: [
        { topic: 'Malware: virus, worm, Trojan', asked: [
          ['2021', 'Explain all the different phases a virus goes through in its lifetime.'],
          ['2023', 'Describe different kinds of viruses and malware.'],
          ['2025', 'Write a note on types of viruses.'],
          ['2021', 'How do worms and viruses compare? Describe the components of a virus and how it protects itself from antivirus software.'],
          ['2024', 'Define generic decryption.'],
        ] },
      ],
      exam: {
        two: ['What is a polymorphic virus?', 'A virus that changes its code (e.g. adds junk instructions, reorders instructions or re-encrypts itself) with every infection so that no fixed signature can detect it.'],
        five: [
          'Explain the phases of a virus.',
          '• Diagram dormant → propagation → triggering → execution\n• One line + example each\n• How infection works (prepend/append, runs first)',
        ],
        ten: [
          'Explain viruses: structure, phases, types and countermeasures.',
          '1. Definition and infection mechanism\n2. Phases diagram\n3. Six types with one example each (Melissa as macro/e-mail)\n4. Stealth and polymorphic tricks\n5. Antivirus generations and generic decryption\n\nExaminer gives marks for: phases, all types, antivirus approaches.',
        ],
      },
      traps: [
        { mistake: 'Confusing stealth and polymorphic', fix: 'Stealth hides its presence (size, interception); polymorphic changes its signature each infection.' },
        { mistake: 'Calling Melissa a worm', fix: 'The slides class Melissa as a virus (needs a human to open it); ILOVEYOU is described as a worm.' },
      ],
      card: [
        'Virus modifies programs to include itself; runs first, then the host',
        'Phases: dormant, propagation, triggering, execution',
        'Types: parasitic, memory-resident, boot sector, stealth, polymorphic (+ macro, metamorphic)',
        'Melissa = Word macro e-mail virus (50 contacts)',
        'Antivirus: signatures, heuristics, activity traps, generic decryption',
      ],
      quiz: [
        ['The phase in which a virus copies itself into other programs is:', ['Dormant', 'Propagation', 'Triggering', 'Execution'], 1, 'Spread.'],
        ['A virus that infects the master boot record is a:', ['Parasitic virus', 'Boot sector virus', 'Macro virus', 'Worm'], 1, 'Slide 39.'],
        ['A virus that changes its signature with every infection is:', ['Stealth', 'Polymorphic', 'Memory-resident', 'Boot sector'], 1, 'Slide 40.'],
        ['Generic decryption works by:', ['Brute-forcing keys', 'Running suspect code in an emulator so the virus decrypts itself', 'Deleting all files', 'Signing programs'], 1, 'CPU emulator.'],
        ['Melissa spread using:', ['A boot sector', 'A Word macro in an e-mail attachment', 'SQL injection', 'Buffer overflow'], 1, 'Slide 41.'],
      ],
    },
    {
      id: 'cns-m15-3',
      title: 'Worms, Melissa vs ILOVEYOU, Stuxnet and Protection',
      summary: 'Self-propagating network worms, signs of infection, the famous cases asked in papers, and virus vs worm vs Trojan.',
      minutes: 25,
      brief: [
        'Worm: replicates itself and sends copies computer to computer over the network — no human needed',
        'Vehicles: e-mail, remote execution, remote login',
        'Signs: disk space shrinking, slow performance, missing or new files',
        'Cases: Melissa (1999, first 50 contacts), ILOVEYOU (2000, whole address book, VBScript worm), Stuxnet (2010, SCADA)',
      ],
      diagram: {
        title: 'How a network worm spreads',
        mermaid: `flowchart LR
  W1["Infected host"] -->|"1. search for targets"| S["Host tables, address books"]
  S -->|"2. connect via e-mail / remote login / exploit"| T["New host"]
  T -->|"3. copy & run itself"| W2["Infected host"]
  W2 -->|"repeat"| W3["…"]`,
        hook: '"Find, connect, copy, run — repeat." A worm needs a network, not a human; a virus needs a human to move it.',
      },
      points: `### Worms (slide 42)
1. A program that **replicates itself** and sends copies **across network connections**.
2. On arrival it activates, replicates and **propagates** again; usually also performs an unwanted function.
3. Uses a **network vehicle**: e-mail facility, remote execution, **remote login**.
4. An e-mail virus resembles a worm, but is classed as a **virus** because it needs **a human** to move it forward.

### Signs your computer has a worm (slide 43)
- **Hard-drive space** keeps shrinking (copies).
- **Speed and performance** drop; programs crash.
- **Missing or new files** appear.
- First step: run a virus scan; stay proactive even if it is clean.

### Case studies (slides 42–44)
| | Melissa (1999) | ILOVEYOU (2000) | Stuxnet (2010) |
|---|---|---|---|
| Type | Macro e-mail **virus** | **Worm** (VBScript) | **Worm** |
| Spread | Word 97/2000 attachment, Outlook | "LOVE-LETTER-FOR-YOU.txt.vbs" | USB + network, Windows flaws |
| Reach | First **50** contacts | **Entire** address book → faster | Targeted SCADA (Iran’s nuclear programme) |
| Damage | Disabled Word security | Overwrote image/office/audio files, hid MP3s | Physically damaged centrifuges |

### Virus vs worm vs Trojan
| | Virus | Worm | Trojan |
|---|---|---|---|
| Needs host | Yes | No | Yes (is a program the user runs) |
| Self-replicates | Yes | Yes | No |
| Spread | User action | Network on its own | User installs it |

### Protection
Antivirus/antimalware, patching, firewalls and IDS, disabling macros, not opening unknown attachments, least privilege, backups, user awareness.`,
      pyq: [
        { topic: 'Malware: virus, worm, Trojan', asked: [
          ['2022', 'Differentiate between virus and worm.'],
          ['2026', 'What is intrusion detection? Explain virus, worm and Trojan with suitable examples.'],
          ['2021', 'List the forms of malware attacks. How can you protect your computer from malware?'],
          ['2017', 'Write a short note on viruses and related threats.'],
        ] },
      ],
      exam: {
        two: ['Differentiate a virus and a worm.', 'A virus attaches to a host program and needs a user action to spread; a worm is a standalone program that copies itself across the network on its own.'],
        five: [
          'Compare the Melissa and ILOVEYOU attacks.',
          '• Year, type (virus vs worm)\n• Vector (Word macro vs .txt.vbs attachment)\n• Spread (50 contacts vs whole address book)\n• Damage\n• Lesson: never open unexpected attachments; disable scripts/macros',
        ],
        ten: [
          'Explain worms with examples and the measures to protect against malware.',
          '1. Definition, network vehicles\n2. Spread diagram\n3. Signs of infection\n4. Cases: ILOVEYOU, Stuxnet (and Melissa for contrast)\n5. Virus vs worm vs Trojan table\n6. Protection measures\n\nExaminer gives marks for: definition, two cases, the comparison table, measures.',
        ],
      },
      traps: [
        { mistake: 'Saying ILOVEYOU was a .txt file', fix: 'It was a VBScript file named .txt.vbs to look like text.' },
        { mistake: 'Saying worms need user action', fix: 'That is the virus; worms spread by themselves.' },
      ],
      card: [
        'Worm: self-replicates over the network (e-mail, remote execution, remote login)',
        'Signs: less disk space, slow, missing/new files',
        'Melissa 1999 macro virus, 50 contacts · ILOVEYOU 2000 VBS worm, whole book · Stuxnet 2010 SCADA',
        'Virus (host + user) vs worm (independent) vs Trojan (no replication)',
      ],
      quiz: [
        ['A worm differs from a virus because it:', ['Needs a host file', 'Spreads across networks on its own', 'Cannot replicate', 'Only deletes files'], 1, 'Slide 42.'],
        ['ILOVEYOU sent itself to:', ['First 50 contacts', 'Every address in the Windows address book', 'Only one contact', 'No one'], 1, 'Slide 44.'],
        ['Stuxnet targeted:', ['Banking websites', 'SCADA systems', 'Smartphones', 'E-mail servers'], 1, 'Slide 42.'],
        ['A sign of a worm infection is:', ['Increasing free disk space', 'Shrinking free disk space and slow performance', 'Faster startup', 'Fewer files'], 1, 'Slide 43.'],
        ['Melissa was written as a:', ['Word macro', 'Boot sector program', 'Java applet', 'SQL script'], 0, 'Slide 44.'],
      ],
    },
  ],
  [
    ['Which malware needs a host program?', ['Worm', 'Zombie', 'Logic bomb', 'None'], 2, 'Taxonomy.', 'easy'],
    ['A program that looks useful but has hidden harmful functions is a:', ['Trojan horse', 'Worm', 'Zombie', 'Logic bomb'], 0, 'Slide 35.', 'easy'],
    ['Trapdoors are commonly created by:', ['Users', 'Developers for debugging', 'Antivirus', 'Firewalls'], 1, 'Slide 33.', 'easy'],
    ['The virus phase activated by a date is:', ['Dormant', 'Propagation', 'Triggering', 'Execution'], 2, 'Triggering.', 'medium'],
    ['A virus that lodges in main memory and infects every program run is:', ['Parasitic', 'Memory-resident', 'Boot sector', 'Polymorphic'], 1, 'Slide 39.', 'easy'],
    ['Using compression to hide the file-size increase is a trick of a:', ['Stealth virus', 'Boot sector virus', 'Zombie', 'Logic bomb'], 0, 'Slide 40.', 'medium'],
    ['Inserting superfluous instructions to change the signature is used by:', ['Stealth virus', 'Polymorphic virus', 'Parasitic virus', 'Trapdoor'], 1, 'Slide 40.', 'medium'],
    ['An e-mail virus is classed as a virus (not a worm) because:', ['It uses e-mail', 'It needs a human to move it forward', 'It is small', 'It is encrypted'], 1, 'Slide 42.', 'medium'],
    ['ILOVEYOU spread faster than Melissa because it:', ['Used USB', 'Mailed the entire address book', 'Was encrypted', 'Targeted Linux'], 1, 'Slide 44.', 'easy'],
    ['Many zombies under one controller form a:', ['Botnet', 'Firewall', 'Realm', 'Cluster key'], 0, 'DDoS.', 'easy'],
    ['Generic decryption technology uses:', ['A CPU emulator', 'RSA', 'A firewall', 'Kerberos'], 0, 'Polymorphic detection.', 'hard'],
    ['Infected program execution order:', ['Original code then virus', 'Virus code first, then original', 'Only virus', 'Random'], 1, 'Slide 38.', 'medium'],
    ['Stuxnet was discovered in:', ['1999', '2000', '2010', '2017'], 2, 'Slide 42.', 'medium'],
    ['A keylogger:', ['Encrypts keys', 'Records keystrokes', 'Distributes keys', 'Signs keys'], 1, 'Spyware type.', 'easy'],
    ['Which replicates by itself across networks?', ['Trojan', 'Logic bomb', 'Worm', 'Trapdoor'], 2, 'Independent replicator.', 'easy'],
    ['Defence against trapdoors:', ['Good software development and update practices', 'Longer RSA keys', 'Radix-64', 'ECB'], 0, 'Slide 33.', 'medium'],
    ['A macro virus infects:', ['Boot sectors', 'Documents such as Word/Excel files', 'Routers', 'BIOS only'], 1, 'Melissa.', 'easy'],
    ['Which is NOT a sign of a worm on slide 43?', ['Hard-drive space loss', 'Slow performance', 'Missing files', 'Better battery life'], 3, 'Slide 43.', 'easy'],
  ]
);
