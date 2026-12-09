/**
 * Company DNA v1 (TPO_PLACEMENT_CLOUD_PLAN.md §5, M3) — what each campus
 * recruiter asks for, in a form the match engine can use.
 *
 * Source: the 2026–27 programme profiles in companyProfiles2026.ts (owner's
 * Company_Profiles.pdf, fact-checked 27 Oct 2026). The free-text eligibility
 * of each profile is kept in `source_text`, next to the numbers read from it.
 * Where a profile says "set per drive" the number is null (the match engine
 * then does not filter on it) and the college sets its own campus value.
 *
 * Skill requirements are a TiEEdu DRAFT derived from each programme's published
 * test pattern (status 'draft'): the content team reviews them (decision D6)
 * and flips status to 'reviewed'. The portal shows "draft" on every one.
 *
 * Requirement: [skill id or 'lang' (best of C/C++/Java/Python), minimum level 1–5, weight 1–3, must-have].
 */

export type ReqTuple = [string, number, number, boolean];
export type BranchFamily = 'cs' | 'circuit' | 'mech' | 'civil' | 'other';

export interface CompanyDnaSeed {
  id: string;
  profile_slug: string;
  company: string;
  programme: string;
  kind: 'mass' | 'premium' | 'contest';
  ctc: [number, number] | null;
  eligibility: {
    min_cgpa: number | null;
    min_pct_10: number | null;
    min_pct_12: number | null;
    max_live_backlogs: number | null;
    max_gap_years: number | null;
    branches: BranchFamily[] | 'all';
  };
  requirements: ReqTuple[];
  source_text: { cutoff: string; backlogs: string; gap: string; degrees: string };
  checked: string;
  status: 'draft' | 'reviewed';
}

/** Mass recruiters: aptitude is the gate, then basic coding and an interview. */
const MASS: ReqTuple[] = [
  ['quant', 3, 3, true],
  ['logical', 3, 3, true],
  ['verbal', 3, 2, true],
  ['dsa_problem', 2, 2, true],
  ['oop', 2, 1, false],
  ['dbms', 2, 1, false],
  ['lang', 2, 1, false],
  ['interview', 2, 1, false],
];

/** Premium fresher tracks: stronger coding and CS core. */
const PREMIUM: ReqTuple[] = [
  ['quant', 3, 2, true],
  ['logical', 3, 2, true],
  ['verbal', 3, 1, true],
  ['dsa_problem', 3, 3, true],
  ['dsa_arrays', 3, 2, true],
  ['dsa_trees', 2, 1, false],
  ['lang', 3, 3, true],
  ['oop', 3, 2, true],
  ['dbms', 3, 2, false],
  ['interview', 3, 1, false],
];

/** Coding contests: problem solving decides everything. */
const CONTEST: ReqTuple[] = [
  ['dsa_problem', 4, 3, true],
  ['dsa_arrays', 4, 2, true],
  ['dsa_trees', 3, 2, false],
  ['dsa_dp', 3, 2, false],
  ['lang', 4, 3, true],
];

const withComm = (base: ReqTuple[], level = 3): ReqTuple[] => [...base.filter(([s]) => s !== 'interview'), ['spoken', level, 2, true], ['interview', 2, 1, false]];

const CHECKED = '2026-10-27';

export const COMPANY_DNA: CompanyDnaSeed[] = [
  {
    id: 'infosys-systems-engineer', profile_slug: 'infosys-systems-engineer', company: 'Infosys', programme: 'Systems Engineer', kind: 'mass', ctc: [3.6, 4.2],
    eligibility: { min_cgpa: 6.0, min_pct_10: 60, min_pct_12: 60, max_live_backlogs: 0, max_gap_years: 2, branches: 'all' },
    requirements: MASS,
    source_text: { cutoff: '60% or 6.0 CGPA throughout', backlogs: 'No active backlogs when applying', gap: 'Up to 2 years', degrees: 'B.E./B.Tech, M.E./M.Tech, MCA, M.Sc' },
    checked: CHECKED, status: 'draft',
  },
  {
    id: 'infosys-dse-sp', profile_slug: 'infosys-dse-sp', company: 'Infosys', programme: 'Digital Specialist / Specialist Programmer', kind: 'premium', ctc: [7, 21],
    eligibility: { min_cgpa: 6.0, min_pct_10: 60, min_pct_12: 60, max_live_backlogs: 0, max_gap_years: 2, branches: 'all' },
    requirements: PREMIUM,
    source_text: { cutoff: '60% or 6.0 CGPA throughout', backlogs: 'No active backlogs when applying', gap: 'Up to 2 years', degrees: 'B.E./B.Tech, M.E./M.Tech, MCA, M.Sc' },
    checked: CHECKED, status: 'draft',
  },
  {
    id: 'tcs-nqt', profile_slug: 'tcs-nqt', company: 'TCS', programme: 'NQT (Ninja / Digital / Prime)', kind: 'mass', ctc: [3.3, 11.5],
    eligibility: { min_cgpa: 6.0, min_pct_10: 60, min_pct_12: 60, max_live_backlogs: 0, max_gap_years: null, branches: 'all' },
    requirements: [...MASS.filter(([s]) => s !== 'dsa_problem'), ['dsa_problem', 2, 3, true]],
    source_text: { cutoff: 'About 60% or 6.0 CGPA throughout academics (10th, 12th/diploma, graduation)', backlogs: 'Rules differ by drive: at most one at some institutes, none active at joining at others', gap: 'Must be declared and justified', degrees: 'B.E./B.Tech, M.E./M.Tech, MCA and M.Sc.' },
    checked: CHECKED, status: 'draft',
  },
  {
    id: 'accenture', profile_slug: 'accenture', company: 'Accenture', programme: 'Associate Software Engineer', kind: 'mass', ctc: [4.5, 6.5],
    eligibility: { min_cgpa: null, min_pct_10: null, min_pct_12: null, max_live_backlogs: 0, max_gap_years: null, branches: 'all' },
    requirements: withComm(MASS),
    source_text: { cutoff: 'Set per drive — check the job posting', backlogs: 'No active backlogs at application or onboarding', gap: 'Not specified publicly', degrees: 'B.E./B.Tech, MCA (or equivalent)' },
    checked: CHECKED, status: 'draft',
  },
  {
    id: 'cognizant-genc', profile_slug: 'cognizant-genc', company: 'Cognizant', programme: 'GenC', kind: 'mass', ctc: [4, 6.75],
    eligibility: { min_cgpa: 6.0, min_pct_10: 60, min_pct_12: 60, max_live_backlogs: 0, max_gap_years: null, branches: 'all' },
    requirements: MASS,
    source_text: { cutoff: '60% (GenC / Pro); 70% across academic levels for GenC Next', backlogs: 'No standing arrears', gap: '', degrees: 'B.E./B.Tech, M.E./M.Tech' },
    checked: CHECKED, status: 'draft',
  },
  {
    id: 'cognizant-digital-nurture', profile_slug: 'cognizant-digital-nurture', company: 'Cognizant', programme: 'Digital Nurture', kind: 'mass', ctc: [4.01, 6.75],
    eligibility: { min_cgpa: 6.0, min_pct_10: 60, min_pct_12: 60, max_live_backlogs: 0, max_gap_years: null, branches: ['cs', 'circuit'] },
    requirements: [...MASS, ['frontend', 2, 1, false], ['backend', 2, 1, false]],
    source_text: { cutoff: '60% or equivalent CGPA throughout', backlogs: 'No active backlogs during selection', gap: '', degrees: 'B.E./B.Tech, M.E./M.Tech — CS, IT, ECE and related' },
    checked: CHECKED, status: 'draft',
  },
  {
    id: 'capgemini-exceller', profile_slug: 'capgemini-exceller', company: 'Capgemini', programme: 'Exceller', kind: 'mass', ctc: [4.25, 7.5],
    eligibility: { min_cgpa: 6.0, min_pct_10: 60, min_pct_12: 60, max_live_backlogs: 0, max_gap_years: null, branches: 'all' },
    requirements: withComm(MASS, 2),
    source_text: { cutoff: 'Set per drive — ~60% is typical', backlogs: 'No active backlogs expected', gap: '', degrees: 'B.E./B.Tech, M.E./M.Tech (all branches)' },
    checked: CHECKED, status: 'draft',
  },
  {
    id: 'wipro-elite-nth', profile_slug: 'wipro-elite-nth', company: 'Wipro', programme: 'Elite NTH', kind: 'mass', ctc: [3.5, 7],
    eligibility: { min_cgpa: 6.0, min_pct_10: 60, min_pct_12: 60, max_live_backlogs: 0, max_gap_years: null, branches: 'all' },
    requirements: [...MASS, ['written', 2, 1, false]],
    source_text: { cutoff: '60% throughout in earlier drives — check the current notice', backlogs: 'All backlogs cleared before joining', gap: '', degrees: 'B.E./B.Tech (some integrated M.Tech)' },
    checked: CHECKED, status: 'draft',
  },
  {
    id: 'ltm-ltimindtree', profile_slug: 'ltm-ltimindtree', company: 'LTM (LTIMindtree)', programme: 'Graduate Engineer Trainee', kind: 'mass', ctc: [3.9, 4.4],
    eligibility: { min_cgpa: 6.0, min_pct_10: 60, min_pct_12: 60, max_live_backlogs: 0, max_gap_years: null, branches: 'all' },
    requirements: MASS,
    source_text: { cutoff: '~60% / 6.0 CGPA in graduation; ~60% in 10th and 12th', backlogs: 'Zero active backlogs when applying', gap: '', degrees: 'B.E./B.Tech — branches per job description' },
    checked: CHECKED, status: 'draft',
  },
  {
    id: 'hcltech-freshers', profile_slug: 'hcltech-freshers', company: 'HCLTech', programme: 'Freshers (+ elite AI track)', kind: 'mass', ctc: [3.5, 22],
    eligibility: { min_cgpa: 6.0, min_pct_10: 60, min_pct_12: 60, max_live_backlogs: 0, max_gap_years: null, branches: ['cs', 'circuit'] },
    requirements: MASS,
    source_text: { cutoff: '~60% throughout (typical)', backlogs: 'No active backlogs', gap: '', degrees: 'B.E./B.Tech, MCA (CS and circuit branches)' },
    checked: CHECKED, status: 'draft',
  },
  {
    id: 'tech-mahindra', profile_slug: 'tech-mahindra', company: 'Tech Mahindra', programme: 'Associate Software Engineer', kind: 'mass', ctc: [3.25, 5.5],
    eligibility: { min_cgpa: 6.0, min_pct_10: 60, min_pct_12: 60, max_live_backlogs: 0, max_gap_years: 1, branches: 'all' },
    requirements: withComm(MASS, 2),
    source_text: { cutoff: '60–70% depending on drive; marks are not rounded up', backlogs: 'No active backlogs', gap: 'Maximum 1 year between programmes', degrees: 'B.E./B.Tech (full-time)' },
    checked: CHECKED, status: 'draft',
  },
  {
    id: 'mphasis-freshers', profile_slug: 'mphasis-freshers', company: 'Mphasis', programme: 'Freshers', kind: 'mass', ctc: [4.25, 6.25],
    eligibility: { min_cgpa: 6.0, min_pct_10: 60, min_pct_12: 60, max_live_backlogs: 0, max_gap_years: null, branches: ['cs', 'circuit'] },
    requirements: withComm(MASS, 3),
    source_text: { cutoff: '60% (6.0 CGPA) in 10th, 12th and degree', backlogs: 'No active backlogs', gap: '', degrees: 'B.E./B.Tech, M.E./M.Tech in CS, IT or EC' },
    checked: CHECKED, status: 'draft',
  },
  {
    id: 'ibm-associate-system-engineer', profile_slug: 'ibm-associate-system-engineer', company: 'IBM', programme: 'Associate System Engineer', kind: 'mass', ctc: [4.5, 6.5],
    eligibility: { min_cgpa: 6.0, min_pct_10: 60, min_pct_12: 60, max_live_backlogs: 0, max_gap_years: null, branches: ['cs'] },
    requirements: [...MASS.filter(([s]) => s !== 'dsa_problem'), ['dsa_problem', 3, 3, true]],
    source_text: { cutoff: '6.0 CGPA / 60% across semesters', backlogs: 'No active backlogs', gap: '', degrees: 'B.E./B.Tech in CSE, IT, AI/ML, DS, Cyber' },
    checked: CHECKED, status: 'draft',
  },
  {
    id: 'hexaware-get-pget', profile_slug: 'hexaware-get-pget', company: 'Hexaware', programme: 'GET / PGET', kind: 'mass', ctc: [4, 6],
    eligibility: { min_cgpa: null, min_pct_10: null, min_pct_12: null, max_live_backlogs: null, max_gap_years: null, branches: 'all' },
    requirements: withComm(MASS, 2),
    source_text: { cutoff: 'Set per drive', backlogs: 'Set per drive', gap: '', degrees: 'B.E./B.Tech (branches per drive)' },
    checked: CHECKED, status: 'draft',
  },
  {
    id: 'virtusa-coder', profile_slug: 'virtusa-coder', company: 'Virtusa', programme: 'Coder', kind: 'mass', ctc: [5, 6.5],
    eligibility: { min_cgpa: null, min_pct_10: null, min_pct_12: null, max_live_backlogs: null, max_gap_years: null, branches: ['cs', 'circuit'] },
    requirements: [...MASS.filter(([s]) => s !== 'dsa_problem'), ['dsa_problem', 3, 3, true]],
    source_text: { cutoff: 'Set per drive', backlogs: 'Set per drive', gap: '', degrees: 'B.E./B.Tech in CSE and ECE' },
    checked: CHECKED, status: 'draft',
  },
  {
    id: 'persistent-systems', profile_slug: 'persistent-systems', company: 'Persistent Systems', programme: 'Graduate Trainee', kind: 'mass', ctc: [4, 6],
    eligibility: { min_cgpa: null, min_pct_10: null, min_pct_12: null, max_live_backlogs: 0, max_gap_years: null, branches: ['cs'] },
    requirements: [...MASS.filter(([s]) => s !== 'dsa_problem' && s !== 'dbms'), ['dsa_problem', 3, 3, true], ['dbms', 3, 2, true]],
    source_text: { cutoff: 'Not published', backlogs: 'No active backlogs preferred', gap: '', degrees: 'B.E./B.Tech, MCA in CS, IT or related' },
    checked: CHECKED, status: 'draft',
  },
  {
    id: 'ntt-data-ase', profile_slug: 'ntt-data-ase', company: 'NTT DATA', programme: 'Associate Software Engineer', kind: 'mass', ctc: null,
    eligibility: { min_cgpa: null, min_pct_10: null, min_pct_12: null, max_live_backlogs: null, max_gap_years: null, branches: ['cs'] },
    requirements: MASS,
    source_text: { cutoff: 'Not published', backlogs: 'Not published', gap: '', degrees: 'B.Tech / M.Tech in CS, IT or equivalent' },
    checked: CHECKED, status: 'draft',
  },
  {
    id: 'deloitte-usi-analyst', profile_slug: 'deloitte-usi-analyst', company: 'Deloitte (USI)', programme: 'Analyst', kind: 'premium', ctc: [6.5, 8.5],
    eligibility: { min_cgpa: 6.0, min_pct_10: 60, min_pct_12: 60, max_live_backlogs: 0, max_gap_years: null, branches: 'all' },
    requirements: withComm([...PREMIUM.filter(([s]) => s !== 'dsa_trees')], 3),
    source_text: { cutoff: '60%+ throughout; some cycles higher', backlogs: 'No active backlogs', gap: '', degrees: 'B.E./B.Tech (branches per posting)' },
    checked: CHECKED, status: 'draft',
  },
  {
    id: 'tcs-codevita', profile_slug: 'tcs-codevita', company: 'TCS', programme: 'CodeVita (hiring contest)', kind: 'contest', ctc: null,
    eligibility: { min_cgpa: null, min_pct_10: null, min_pct_12: null, max_live_backlogs: null, max_gap_years: null, branches: 'all' },
    requirements: CONTEST,
    source_text: { cutoff: 'None', backlogs: 'Not a criterion', gap: 'Not applicable', degrees: 'UG/PG students in any science or engineering stream' },
    checked: CHECKED, status: 'draft',
  },
  {
    id: 'infosys-hackwithinfy', profile_slug: 'infosys-hackwithinfy', company: 'Infosys', programme: 'HackWithInfy (hiring contest)', kind: 'contest', ctc: [3.6, 21],
    eligibility: { min_cgpa: null, min_pct_10: null, min_pct_12: null, max_live_backlogs: null, max_gap_years: null, branches: 'all' },
    requirements: CONTEST,
    source_text: { cutoff: 'Not a stated criterion', backlogs: 'Check the season notice', gap: 'Not applicable', degrees: 'B.E./B.Tech, M.E./M.Tech students' },
    checked: CHECKED, status: 'draft',
  },
];
