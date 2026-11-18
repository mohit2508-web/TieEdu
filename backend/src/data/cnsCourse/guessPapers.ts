// Guess papers (CNS_EXAM_COURSE_PLAN.md §6).
//
// Each question is tagged with its PYQ topic family, so the share of marks that
// comes from repeat topics is COMPUTED from pyqAnalysis.ts and printed on the
// paper — never typed by hand. test:cns fails if a paper drops below 60%.
// Numerical answer keys were computed by script before being written here.
import { PYQ_STATS } from './pyqAnalysis';

export interface GuessQuestion {
  m: 2 | 5 | 10;
  q: string;
  topic: string;
  /** Lesson that holds the model answer. */
  ref: string;
  /** Short answer key for numericals. */
  key?: string;
}

export interface GuessPaper {
  id: string;
  title: string;
  a: GuessQuestion[]; // 10 × 2, all compulsory
  b: GuessQuestion[]; // attempt 6 of 8 × 5
  c: GuessQuestion[]; // attempt 5 of 7 × 10
}

const g = (m: 2 | 5 | 10, q: string, topic: string, ref: string, key?: string): GuessQuestion => ({ m, q, topic, ref, key });

export const GUESS_PAPERS: GuessPaper[] = [
  {
    id: 'gp1',
    title: 'Guess Paper 1',
    a: [
      g(2, 'Differentiate active and passive attacks with one example each.', 'Security attacks: passive vs active', 'cns-m1-2'),
      g(2, 'Find gcd(1970, 1066) using Euclid’s algorithm.', 'Euclid / extended Euclid / modular inverse', 'cns-m3-1', '2'),
      g(2, 'State Fermat’s little theorem with an example.', 'Fermat & Euler theorems, Euler totient', 'cns-m3-2'),
      g(2, 'Differentiate block cipher and stream cipher.', 'Block vs stream cipher', 'cns-m4-1'),
      g(2, 'What is a MAC? State one requirement of a MAC function.', 'MAC: concept, requirements, MAC vs hash', 'cns-m7-2'),
      g(2, 'Define weak collision resistance.', 'Hash requirements / collision resistance', 'cns-m8-1'),
      g(2, 'List the services provided by a digital signature.', 'Digital signature: concept, requirements, services', 'cns-m12-2'),
      g(2, 'Differentiate transport mode and tunnel mode in IPSec.', 'IPSec', 'cns-m19-1'),
      g(2, 'State the design goals of a firewall.', 'Firewalls', 'cns-m16-1'),
      g(2, 'List the three classes of intruders.', 'Intrusion detection / intruders', 'cns-m16-4'),
    ],
    b: [
      g(5, 'Explain the security services and mechanisms defined in X.800.', 'OSI security architecture / X.800', 'cns-m1-2'),
      g(5, 'Encrypt "INSTRUMENTS" using Playfair with the keyword MONARCHY.', 'Playfair cipher', 'cns-m2-2', 'GATLMZCLRQXA'),
      g(5, 'Explain the Feistel cipher structure with a diagram.', 'Feistel / block design / confusion-diffusion', 'cns-m4-1'),
      g(5, 'Explain HMAC with its design objectives.', 'HMAC / CMAC', 'cns-m7-3'),
      g(5, 'State the requirements of Kerberos and differentiate version 4 and version 5.', 'Kerberos', 'cns-m13-4'),
      g(5, 'List the services of PGP and explain how PGP provides confidentiality.', 'PGP', 'cns-m17-1'),
      g(5, 'Explain the phases and types of viruses.', 'Malware: virus, worm, Trojan', 'cns-m15-2'),
      g(5, 'Explain the four phases of the SSL handshake.', 'SSL/TLS', 'cns-m18-4'),
    ],
    c: [
      g(10, 'Explain the RSA algorithm. Perform encryption and decryption for p = 7, q = 11, e = 17, M = 8.', 'RSA: algorithm + numerical', 'cns-m10-2', 'n = 77, φ = 60, d = 53, C = 57'),
      g(10, 'Explain Diffie–Hellman key exchange. Users A and B use q = 71, α = 7, X_A = 5, X_B = 12: find Y_A, Y_B and the shared key. How is it vulnerable to man-in-the-middle?', 'Diffie-Hellman: explain + numerical', 'cns-m14-1', 'Y_A = 51, Y_B = 4, K = 30'),
      g(10, 'Explain DES encryption with the overall structure and the round function.', 'DES: structure, round, S-box', 'cns-m4-2'),
      g(10, 'Explain SHA-512 with block diagrams (padding, message schedule, round function).', 'SHA-512 / SHA-1', 'cns-m9-1'),
      g(10, 'Explain the Digital Signature Standard: key generation, signing and verification.', 'DSS / DSA', 'cns-m12-4'),
      g(10, 'Explain the IPSec Authentication Header and ESP with packet formats.', 'IPSec', 'cns-m19-2'),
      g(10, 'Explain the types of firewalls and the DMZ configuration with diagrams.', 'Firewalls', 'cns-m16-3'),
    ],
  },
  {
    id: 'gp2',
    title: 'Guess Paper 2',
    a: [
      g(2, 'Define the CIA triad.', 'CIA triad / security goals', 'cns-m1-1'),
      g(2, 'Find 7⁻¹ mod 26.', 'Euclid / extended Euclid / modular inverse', 'cns-m3-1', '15'),
      g(2, 'Compute φ(35) and state Euler’s theorem.', 'Fermat & Euler theorems, Euler totient', 'cns-m3-2', 'φ(35) = 24'),
      g(2, 'How does steganography differ from cryptography?', 'Steganography', 'cns-m2-4'),
      g(2, 'Why does DES need the expansion permutation?', 'DES: structure, round, S-box', 'cns-m4-2'),
      g(2, 'What is the birthday paradox?', 'Birthday attack', 'cns-m8-2'),
      g(2, 'Differentiate a MAC and a hash function.', 'MAC: concept, requirements, MAC vs hash', 'cns-m7-2'),
      g(2, 'What is a session key?', 'Key distribution / KDC / Needham-Schroeder', 'cns-m13-1'),
      g(2, 'Why does PGP compress after signing and before encryption?', 'PGP', 'cns-m17-2'),
      g(2, 'Differentiate a virus and a worm.', 'Malware: virus, worm, Trojan', 'cns-m15-3'),
    ],
    b: [
      g(5, 'Encrypt "EXPLANATION" using the Vigenère cipher with key "LEG".', 'Caesar / additive / affine / Vigenere / mono-poly', 'cns-m2-3', 'PBVWETLXOZR'),
      g(5, 'Solve using CRT: x ≡ 1 (mod 5), x ≡ 2 (mod 7), x ≡ 3 (mod 9), x ≡ 4 (mod 11).', 'Chinese Remainder Theorem', 'cns-m3-3', 'x = 1731 (M = 3465)'),
      g(5, 'Explain the four transformations of an AES round.', 'AES: structure and round transformations', 'cns-m5-2'),
      g(5, 'Explain CBC and CTR modes with diagrams and compare them.', 'Block cipher modes', 'cns-m6-1'),
      g(5, 'Explain the X.509 certificate format and the reasons for revocation.', 'X.509 certificates / revocation', 'cns-m14-3'),
      g(5, 'Differentiate symmetric and asymmetric cryptography.', 'Symmetric vs asymmetric / cipher model', 'cns-m10-1'),
      g(5, 'Explain statistical anomaly and rule-based intrusion detection.', 'Intrusion detection / intruders', 'cns-m16-4'),
      g(5, 'Explain the functions of S/MIME.', 'S/MIME and MIME', 'cns-m17-4'),
    ],
    c: [
      g(10, 'Perform RSA for p = 17, q = 11, e = 7, M = 88 and discuss the attacks on RSA.', 'RSA: algorithm + numerical', 'cns-m10-3', 'n = 187, φ = 160, d = 23, C = 11'),
      g(10, 'Explain Diffie–Hellman with g = 7, p = 23, private keys 3 and 6. Show that 7 is a primitive root of 23.', 'Diffie-Hellman: explain + numerical', 'cns-m14-1', 'R₁ = 21, R₂ = 4, K = 18'),
      g(10, 'Explain the working of Kerberos with a neat diagram.', 'Kerberos', 'cns-m13-3'),
      g(10, 'Explain the digital signature process and the ElGamal digital signature scheme.', 'Digital signature: concept, requirements, services', 'cns-m12-3'),
      g(10, 'Explain the three ways of using a MAC with diagrams and the brute-force analysis of MACs.', 'MAC: concept, requirements, MAC vs hash', 'cns-m7-2'),
      g(10, 'Explain malicious programs: classification, worms, and the Melissa and ILOVEYOU cases.', 'Malware: virus, worm, Trojan', 'cns-m15-3'),
      g(10, 'Explain IPSec: modes of operation, security associations and benefits.', 'IPSec', 'cns-m19-1'),
    ],
  },
  {
    id: 'gp3',
    title: 'Guess Paper 3',
    a: [
      g(2, 'What is cryptanalysis? Name two attack models.', 'Cryptanalysis / brute force / attack models', 'cns-m2-4'),
      g(2, 'Encrypt "ANNA" with the Caesar cipher (k = 3).', 'Caesar / additive / affine / Vigenere / mono-poly', 'cns-m2-1', 'DQQD'),
      g(2, 'Find all primitive roots of 11.', 'Primitive roots', 'cns-m3-2', '2, 6, 7, 8'),
      g(2, 'Is ⟨Z₆, +, ×⟩ a field? Justify.', 'Groups, rings, fields, GF(p), GF(2^n)', 'cns-m3-4', 'No — 2, 3, 4 have no inverse'),
      g(2, 'Define the avalanche effect.', 'Feistel / block design / confusion-diffusion', 'cns-m4-1'),
      g(2, 'Which AES transformation is skipped in the last round?', 'AES: structure and round transformations', 'cns-m5-1', 'MixColumns'),
      g(2, 'What is an X.509 certificate?', 'X.509 certificates / revocation', 'cns-m14-3'),
      g(2, 'List the four requirements of Kerberos.', 'Kerberos', 'cns-m13-4'),
      g(2, 'What is Transport Layer Security?', 'SSL/TLS', 'cns-m18-1'),
      g(2, 'What is a stateful inspection firewall?', 'Firewalls', 'cns-m16-2'),
    ],
    b: [
      g(5, 'Encrypt "SAVETHEKINGFROMATTACK" with the rail fence technique (3 rails).', 'Transposition: rail fence / columnar', 'cns-m2-4', 'STIRTKAEHKNFOATCVEGMA'),
      g(5, 'Find 550⁻¹ mod 1759 using the extended Euclidean algorithm.', 'Euclid / extended Euclid / modular inverse', 'cns-m3-1', '355'),
      g(5, 'Define Euler’s totient and prove φ(pq) = (p − 1)(q − 1).', 'Fermat & Euler theorems, Euler totient', 'cns-m3-2'),
      g(5, 'Explain SHA-512 padding and the message schedule (give W₁₆–W₁₉).', 'SHA-512 / SHA-1', 'cns-m9-2'),
      g(5, 'Explain the man-in-the-middle attack on Diffie–Hellman and the Station-to-Station fix.', 'Diffie-Hellman: man-in-the-middle', 'cns-m14-2'),
      g(5, 'Differentiate direct and arbitrated digital signatures.', 'Digital signature: concept, requirements, services', 'cns-m12-1'),
      g(5, 'Compare firewall, IPS and IDS.', 'Intrusion detection / intruders', 'cns-m16-4'),
      g(5, 'Explain the PGP message format and Radix-64 conversion with an example.', 'PGP', 'cns-m17-2', 'kZqI for the slide example'),
    ],
    c: [
      g(10, 'Explain RSA. You intercept C = 8 sent to a user with e = 13, n = 33: find M.', 'RSA: algorithm + numerical', 'cns-m10-3', 'd = 17, M = 2'),
      g(10, 'Explain Diffie–Hellman with q = 353, α = 3, X_A = 97, X_B = 233.', 'Diffie-Hellman: explain + numerical', 'cns-m14-1', 'Y_A = 40, Y_B = 248, K = 160'),
      g(10, 'Explain the AES structure and the key expansion process.', 'AES: structure and round transformations', 'cns-m5-3'),
      g(10, 'Explain the requirements of hash functions and the birthday attack.', 'Hash requirements / collision resistance', 'cns-m8-1'),
      g(10, 'Explain the SSL architecture, the Record Protocol and the Handshake Protocol.', 'SSL/TLS', 'cns-m18-3'),
      g(10, 'Explain OSI security architecture: attacks, services and mechanisms.', 'OSI security architecture / X.800', 'cns-m1-2'),
      g(10, 'Explain SET and the dual signature.', 'SET and dual signature', 'cns-m19-3'),
    ],
  },
];

const statOf = (topic: string) => {
  const s = PYQ_STATS.find((t) => t.topic === topic);
  if (!s) throw new Error(`guessPapers: unknown topic "${topic}"`);
  return s;
};

/** Share of a paper’s marks that come from topics asked in ≥ 30% of past papers (tiers "most" + "often"). */
export function repeatShare(p: GuessPaper): { pct: number; repeatMarks: number; totalMarks: number } {
  const all = [...p.a, ...p.b, ...p.c];
  const totalMarks = all.reduce((n, q) => n + q.m, 0);
  const repeatMarks = all.filter((q) => statOf(q.topic).pct >= 30).reduce((n, q) => n + q.m, 0);
  return { pct: Math.round((100 * repeatMarks) / totalMarks), repeatMarks, totalMarks };
}

export const tierTag = (topic: string): string => {
  const s = statOf(topic);
  const icon = s.tier === 'most' ? '🔴' : s.tier === 'often' ? '🟠' : s.tier === 'sometimes' ? '🟡' : '⚪';
  return `${icon} ${s.papers}/${s.of}`;
};
