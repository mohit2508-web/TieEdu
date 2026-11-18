// Cryptography and Network Security — Complete Exam Preparation.
//
// Free course for every university's CNS / Information Security paper:
// Term 1 (basics, classical ciphers, number theory, DES, AES, modes),
// Term 2 (MAC, hash, SHA-512, RSA, ElGamal, signatures) and
// Term 3 (key distribution, Kerberos, DH, PKI, malware, firewalls, IDS,
// PGP, S/MIME, SSL, IPSec, SET), then a PYQ & exam room.
//
// Plan: CNS_EXAM_COURSE_PLAN.md. No university is named anywhere.
import type { Course, CourseModule, CourseExamPrepUnit, ExamQuestion } from '../db';
import { COURSE_ID, placeOptions, TOPIC_LESSONS } from './helpers';
import { PYQ_STATS } from './pyqAnalysis';
import { module1 } from './module1';
import { module2 } from './module2';
import { module3 } from './module3';
import { module4 } from './module4';
import { module5 } from './module5';
import { module6 } from './module6';
import { module7 } from './module7';
import { module8 } from './module8';
import { module9 } from './module9';
import { module10 } from './module10';
import { module11 } from './module11';
import { module12 } from './module12';
import { module13 } from './module13';
import { module14 } from './module14';
import { module15 } from './module15';
import { module16 } from './module16';
import { module17 } from './module17';
import { module18 } from './module18';
import { module19 } from './module19';
// Module 20 must stay last: it reads the topic registry the other modules fill.
import { module20 } from './module20';

export const modules: CourseModule[] = [module1, module2, module3, module4, module5, module6, module7, module8, module9, module10, module11, module12, module13, module14, module15, module16, module17, module18, module19, module20];

/**
 * Final Exam-Ready Test bank: every module-test question, re-keyed so a final
 * attempt never shares ids (and stored answers) with a module attempt.
 */
const examBank: ExamQuestion[] = modules.flatMap((m) =>
  (m.test?.bank || []).map((q) => {
    const id = `cns-final-${q.id}`;
    const correctText = q.options[q.correct_index];
    const orig = q.options.slice();
    return { ...q, id, ...placeOptions(id, orig, orig.indexOf(correctText)) };
  })
);

/** Exam-prep units come straight from the lessons, so they never drift from the content. */
/** Real past-paper wordings taught in a module's lessons (year only, never a university). */
const pyqsFor = (lessonIds: Set<string>) => {
  const seen = new Set<string>();
  const out: { year: string; question: string }[] = [];
  for (const list of TOPIC_LESSONS.values())
    for (const l of list)
      if (lessonIds.has(l.id))
        for (const [year, question] of l.asked) if (!seen.has(question)) { seen.add(question); out.push({ year, question }); }
  return out;
};

const examUnits: CourseExamPrepUnit[] = modules.filter((m) => m.id !== 'cns-m20').map((m) => {
  const blocks = m.lessons.flatMap((l) => l.blocks);
  return {
    title: m.title.replace(/^Module (\d+) — /, 'M$1 · '),
    summary: blocks
      .filter((b) => b.block_type === 'summary')
      .flatMap((b) => (b.payload as any).points as string[])
      .join(' · '),
    questions: blocks.filter((b) => b.block_type === 'exam_angle').map((b) => String((b.payload as any).question)),
    pyqs: pyqsFor(new Set(m.lessons.map((l) => l.id))),
  };
});

const totalMinutes = modules.reduce((n, m) => n + m.lessons.reduce((k, l) => k + l.duration_minutes, 0), 0);

export function getCnsCourse(): Course {
  return {
    id: COURSE_ID,
    slug: 'cryptography-network-security',
    seed_version: 1,
    title: 'Cryptography and Network Security',
    subtitle: 'Complete Exam Preparation — theory, numericals, PYQs and guess papers for 2, 5 and 10-mark questions.',
    description: `**Everything you need to walk into your Cryptography and Network Security exam ready.**

- All three terms of the standard syllabus, for every university
- A diagram for every algorithm and protocol, with a memory hook to redraw it
- Every numerical solved step by step
- Every topic answered at 2, 5 and 10 marks
- Topic-wise PYQs, guess papers, mock papers and a cheat sheet
- Free, with a Certificate of Exam Readiness`,
    category: 'Computer Science',
    level: 'intermediate',
    is_free: true,
    price_inr: 0,
    thumbnail_url: '/api/covers/course/cryptography-network-security.svg',
    thumbnail_alt: 'Cryptography and Network Security — Complete Exam Preparation course cover',
    tags: [
      'cryptography', 'network-security', 'information-security', 'cns', 'exam-prep', 'pyq',
      'rsa', 'des', 'aes', 'sha-512', 'kerberos', 'ssl', 'ipsec', 'pgp', 'firewall',
    ],
    outcomes: [
      'Write full 2, 5 and 10-mark answers for every CNS topic',
      'Solve classical-cipher, number-theory, RSA, ElGamal, Diffie-Hellman and DSS numericals step by step',
      'Draw and label every standard diagram: DES round, AES round, SHA-512, Kerberos, SSL handshake, IPSec, PGP, SET',
      'Explain MAC, hash, digital signatures, key distribution and PKI precisely',
      'Classify malware, firewalls and intrusion detection approaches',
      'Know which questions repeat in past papers and practise them under exam conditions',
    ],
    prerequisite_course_id: null,
    certificate_eligible: true,
    published: false,
    created_at: '2026-11-18T09:00:00.000Z',
    updated_at: '2026-11-18T09:00:00.000Z',
    instructor_id: null,
    about_course: `### What you get
- **20 modules, 74 lessons** — Term 1, Term 2 and Term 3
- **Every lesson in 8 short parts:** in 30 seconds · diagram · memory hook · explained in points · worked example · 2/5/10-mark answers · traps · revision card
- **Quick check** after every lesson and a **module test** after every module
- **PYQs topic-wise**, with how often each was asked
- **3 guess papers** and **3 mock papers** in the 2/5/10-mark pattern
- **Cheat sheet** and a **last-24-hours plan**
- **Final Exam-Ready Test** → **Certificate of Exam Readiness**

### How to use it
1. Study a module → take its module test → fix the questions you got wrong
2. After each term, revise with the revision cards
3. Last two weeks: PYQs, guess papers, mocks
4. Pass the Final Exam-Ready Test and collect your certificate

### Paper pattern used in this course
| Section | Questions | Marks |
|---|---|---|
| A — Short | 10 × 2 | 20 |
| B — Medium | 6 of 8 × 5 | 30 |
| C — Long | 5 of 7 × 10 | 50 |`,
    prerequisites: [
      'Basic school algebra (remainders, powers)',
      'No prior cryptography needed — Module 3 teaches all the number theory used',
    ],
    audience: [
      'B.Tech / BE / BCA / MCA / B.Sc students with Cryptography & Network Security or Information Security',
      'Any university, any semester',
      'Anyone preparing for a security interview who wants the fundamentals right',
    ],
    audio_language: '',
    caption_language: '',
    branch: 'cse',
    branch_label: 'CSE / IT core',
    certificate_tier: 'professional',
    estimated_hours: Math.max(1, Math.round(totalMinutes / 60)),
    perks: [
      { key: 'certificate', label: 'Certificate of Exam Readiness' },
      { key: 'xp', label: 'XP on the leaderboard' },
    ],
    exam_prep: {
      target: 'University end-semester exam — Cryptography & Network Security (2, 5 and 10-mark pattern)',
      units: examUnits,
      // The most-asked topic families first (🔴 then 🟠), from the PYQ counts.
      important_questions: [...PYQ_STATS]
        .filter((t) => t.pct >= 30)
        .sort((a, b) => b.papers - a.papers)
        .map((t) => `${t.topic} — asked in ${t.papers} of ${t.of} papers`),
      previous_year_questions: pyqsFor(new Set(modules.flatMap((m) => m.lessons.map((l) => l.id)))),
    },
    certificate_style: {
      header: 'CERTIFICATE OF EXAM READINESS',
      title: 'Certificate of Exam Readiness',
      body: 'has completed the full exam preparation programme in',
      closing: 'and is ready for the exam.',
      show_score: true,
      badge: 'Exam Ready',
    },
    linkedin_share: {
      required: true,
      organization_name: 'TiEEdu',
      organization_url: 'https://www.linkedin.com/company/tieedu/',
      post_text:
        'I just earned my Certificate of Exam Readiness in Cryptography and Network Security from @TiEEdu — 20 modules, real PYQ analysis, guess papers and a final exam-ready test. Verify it here: {verify_url}\n\n#Cryptography #NetworkSecurity #CyberSecurity #ExamReady #TiEEdu',
    },
    exam: {
      question_count: Math.min(60, examBank.length),
      duration_minutes: 75,
      passing_percent: 70,
      retake_cooldown_hours: 24,
      distinction_percent: 90,
      bank: examBank,
    },
    modules,
  };
}
