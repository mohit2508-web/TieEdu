/**
 * Skill Passport core (TPO_PLACEMENT_CLOUD_PLAN.md §3, M2). Pure: no database.
 *
 *  - SKILLS: the national taxonomy, 34 skills in 8 domains, levels 0–5.
 *  - evidenceFromAttempt(): turns one scored TiEEdu test attempt (skill test
 *    or company mock, in-house or on TiEEdu Exam) into skill evidence: the
 *    whole score for the skills the test measures, and section/topic scores
 *    for the skills a section measures (e.g. an Infosys mock's Verbal part).
 *  - levelOf(): combines evidence into a level with a confidence.
 *
 * Honest rules, shown to TPOs on the Skills page:
 *  - Only tests count. Nothing a student types about themselves raises a level.
 *  - Proctored results (TiEEdu Exam) weigh 1.0, practice tests 0.5; a test the
 *    exam team flagged for integrity is held out until reviewed.
 *  - A result loses half its weight every 180 days, so old scores fade.
 *  - Practice tests alone can show "good" (3) at most; "expert" (5) needs two
 *    proctored results.
 */

export type DomainId = 'aptitude' | 'programming' | 'dsa' | 'cs_core' | 'web' | 'data_ai' | 'cloud_tools' | 'soft';

export interface SkillDef {
  id: string;
  name: string;
  domain: DomainId;
  /** TiEEdu skill-test slugs whose whole score is evidence for this skill. */
  tests?: string[];
  /** Section/topic names (lower case, substring match) that are evidence for this skill. */
  sections?: string[];
}

export const DOMAINS: { id: DomainId; name: string }[] = [
  { id: 'aptitude', name: 'Aptitude' },
  { id: 'programming', name: 'Programming' },
  { id: 'dsa', name: 'DSA' },
  { id: 'cs_core', name: 'CS core' },
  { id: 'web', name: 'Web' },
  { id: 'data_ai', name: 'Data & AI' },
  { id: 'cloud_tools', name: 'Cloud & tools' },
  { id: 'soft', name: 'Communication' },
];

export const SKILLS: SkillDef[] = [
  // Aptitude
  { id: 'quant', name: 'Quantitative', domain: 'aptitude', tests: ['quantitative-aptitude'], sections: ['quant', 'mathemat', 'arithmetic', 'numerical', 'numeric ability'] },
  { id: 'logical', name: 'Logical reasoning', domain: 'aptitude', tests: ['logical-reasoning'], sections: ['logical', 'reasoning', 'puzzle'] },
  { id: 'verbal', name: 'Verbal ability', domain: 'aptitude', tests: ['verbal-ability'], sections: ['verbal', 'english', 'grammar', 'reading comprehension'] },
  { id: 'data_interp', name: 'Data interpretation', domain: 'aptitude', tests: ['data-interpretation'], sections: ['data interpretation'] },
  // Programming
  { id: 'c', name: 'C', domain: 'programming', tests: ['c'] },
  { id: 'cpp', name: 'C++', domain: 'programming', tests: ['cpp'] },
  { id: 'java', name: 'Java', domain: 'programming', tests: ['java'] },
  { id: 'python', name: 'Python', domain: 'programming', tests: ['python'] },
  { id: 'javascript', name: 'JavaScript', domain: 'programming', tests: ['javascript', 'typescript'] },
  // DSA (sub-skills come from the DSA test's topics and coding sections)
  { id: 'dsa_arrays', name: 'Arrays & strings', domain: 'dsa', sections: ['array', 'string', 'hashing', 'sorting', 'searching'] },
  { id: 'dsa_linear', name: 'Lists, stacks, queues', domain: 'dsa', sections: ['linked list', 'stack', 'queue'] },
  { id: 'dsa_trees', name: 'Trees & graphs', domain: 'dsa', sections: ['tree', 'graph', 'heap'] },
  { id: 'dsa_dp', name: 'DP & greedy', domain: 'dsa', sections: ['dynamic programming', 'greedy', 'recursion', 'backtracking'] },
  { id: 'dsa_problem', name: 'Problem solving', domain: 'dsa', tests: ['dsa'], sections: ['pseudo', 'coding', 'programming logic', 'problem solving'] },
  // CS core
  { id: 'oop', name: 'OOP', domain: 'cs_core', tests: ['oop'], sections: ['oop', 'object oriented'] },
  { id: 'dbms', name: 'DBMS & SQL', domain: 'cs_core', tests: ['dbms', 'sql', 'mysql', 'postgresql', 'oracle', 'mssql'], sections: ['dbms', 'sql', 'database'] },
  { id: 'os', name: 'Operating systems', domain: 'cs_core', tests: ['os'], sections: ['operating system'] },
  { id: 'networks', name: 'Computer networks', domain: 'cs_core', tests: ['cn'], sections: ['network'] },
  // Web
  { id: 'html_css', name: 'HTML & CSS', domain: 'web', tests: ['html', 'css', 'tailwind'] },
  { id: 'frontend', name: 'Frontend frameworks', domain: 'web', tests: ['react', 'angular', 'vue', 'nextjs'] },
  { id: 'backend', name: 'Backend & APIs', domain: 'web', tests: ['nodejs', 'expressjs', 'django', 'flask', 'laravel', 'rest-api'] },
  { id: 'web_basics', name: 'Web fundamentals', domain: 'web', tests: ['web-fundamentals'] },
  // Data & AI
  { id: 'analytics', name: 'Excel & analytics', domain: 'data_ai', tests: ['excel', 'power-bi', 'tableau', 'data-visualization', 'pandas'] },
  { id: 'statistics', name: 'Statistics', domain: 'data_ai', tests: ['statistics'] },
  { id: 'ml', name: 'Machine learning', domain: 'data_ai', tests: ['machine-learning', 'deep-learning', 'nlp', 'computer-vision', 'tensorflow', 'pytorch'] },
  { id: 'gen_ai', name: 'Generative AI', domain: 'data_ai', tests: ['generative-ai'] },
  // Cloud & tools
  { id: 'git', name: 'Git', domain: 'cloud_tools', tests: ['git'] },
  { id: 'linux', name: 'Linux & shell', domain: 'cloud_tools', tests: ['linux', 'bash'] },
  { id: 'cloud', name: 'Cloud basics', domain: 'cloud_tools', tests: ['aws', 'azure', 'gcp'] },
  { id: 'devops', name: 'DevOps', domain: 'cloud_tools', tests: ['docker', 'kubernetes', 'ci-cd', 'jenkins', 'devops', 'terraform', 'ansible'] },
  { id: 'testing', name: 'Software engineering', domain: 'cloud_tools', tests: ['software-engineering', 'system-design'] },
  // Communication
  { id: 'spoken', name: 'Spoken English', domain: 'soft', tests: ['spoken-english'] },
  { id: 'written', name: 'Written communication', domain: 'soft', tests: ['business-communication'], sections: ['essay', 'email writing', 'written'] },
  { id: 'interview', name: 'Interview skills', domain: 'soft', tests: ['interview-skills'] },
];

export const SKILL_BY_ID = new Map(SKILLS.map((s) => [s.id, s]));

export const LEVEL_NAMES = ['Not shown', 'Basic', 'Working', 'Good', 'Strong', 'Expert'] as const;

/** Score bands for a level (percentage of the weighted evidence). */
export const LEVEL_BANDS: Array<[number, number]> = [
  [90, 5],
  [78, 4],
  [62, 3],
  [45, 2],
  [25, 1],
];

export const HALF_LIFE_DAYS = 180;
export const MAX_AGE_DAYS = 540;
export const WEIGHT_PROCTORED = 1.0;
export const WEIGHT_PRACTICE = 0.5;
/** A section must hold at least this many questions to count on its own. */
export const MIN_SECTION_QUESTIONS = 3;

export type EvidenceSource = 'exam' | 'practice';

export interface SkillEvidence {
  skill_id: string;
  /** attempt id + ':' + skill id + ':' + part — stable, so a re-sync never duplicates. */
  ref: string;
  attempt_id: string;
  test_slug: string;
  test_name: string;
  part: string | null;
  score_pct: number;
  source: EvidenceSource;
  held: boolean;
  taken_at: string;
}

export interface AttemptLike {
  id: string;
  status: string;
  score?: number | null;
  percentage?: number | null;
  submittedAt?: string | null;
  updated_at?: string | null;
  topicPerformance?: Array<{ topicName?: string; correct?: number; total?: number; percentage?: number }>;
  examPortal?: { flagged?: boolean } | null;
}

const matchesSection = (name: string, keys: string[] | undefined) => {
  if (!keys?.length) return false;
  const n = name.toLowerCase();
  return keys.some((k) => n.includes(k));
};

/**
 * One attempt → evidence. `testSlug` is the skill-test slug (e.g. 'react') or,
 * for a company mock, its own slug (sections then decide the skills).
 */
export function evidenceFromAttempt(attempt: AttemptLike, testSlug: string, testName: string): SkillEvidence[] {
  if (attempt.status !== 'submitted' && attempt.status !== 'timed_out') return [];
  const whole = Number(attempt.percentage ?? attempt.score);
  if (!Number.isFinite(whole)) return [];
  const source: EvidenceSource = attempt.examPortal ? 'exam' : 'practice';
  const held = Boolean(attempt.examPortal?.flagged);
  const taken_at = attempt.submittedAt || attempt.updated_at || new Date(0).toISOString();
  const out: SkillEvidence[] = [];
  const seen = new Set<string>();
  const push = (skill: SkillDef, pct: number, part: string | null) => {
    const ref = `${attempt.id}:${skill.id}:${part || '*'}`;
    if (seen.has(ref)) return;
    seen.add(ref);
    out.push({
      skill_id: skill.id,
      ref,
      attempt_id: attempt.id,
      test_slug: testSlug,
      test_name: testName,
      part,
      score_pct: Math.max(0, Math.min(100, Math.round(pct))),
      source,
      held,
      taken_at,
    });
  };

  // Whole-test evidence. A skill measured by the whole test never also takes
  // evidence from that test's own topics (one attempt, one vote per skill).
  const whole_skills = new Set<string>();
  for (const s of SKILLS) {
    if (s.tests?.includes(testSlug)) {
      push(s, whole, null);
      whole_skills.add(s.id);
    }
  }

  // Section / topic evidence (company mock sections, DSA topics).
  for (const t of attempt.topicPerformance || []) {
    const name = String(t.topicName || '');
    const total = Number(t.total || 0);
    if (!name || total < MIN_SECTION_QUESTIONS) continue;
    const pct = Number.isFinite(Number(t.percentage)) ? Number(t.percentage) : (Number(t.correct || 0) / total) * 100;
    for (const s of SKILLS) {
      if (whole_skills.has(s.id)) continue;
      if (matchesSection(name, s.sections)) push(s, pct, name.slice(0, 80));
    }
  }
  return out;
}

export interface SkillLevel {
  skill_id: string;
  level: number;
  score: number;
  confidence: 'low' | 'medium' | 'high';
  evidence: number;
  proctored: number;
  last_at: string | null;
  capped: boolean;
}

const ageDays = (iso: string, now: number) => Math.max(0, (now - Date.parse(iso)) / 86_400_000);

/** Combines one skill's evidence into a level. Held (flagged) and very old evidence is ignored. */
export function levelOf(skillId: string, evidence: SkillEvidence[], now: number = Date.now()): SkillLevel | null {
  const usable = evidence.filter((e) => e.skill_id === skillId && !e.held && ageDays(e.taken_at, now) <= MAX_AGE_DAYS);
  if (!usable.length) return null;
  let wSum = 0;
  let sSum = 0;
  for (const e of usable) {
    const w = (e.source === 'exam' ? WEIGHT_PROCTORED : WEIGHT_PRACTICE) * Math.pow(0.5, ageDays(e.taken_at, now) / HALF_LIFE_DAYS);
    wSum += w;
    sSum += w * e.score_pct;
  }
  const score = wSum > 0 ? sSum / wSum : 0;
  let level = 0;
  for (const [min, l] of LEVEL_BANDS) {
    if (score >= min) {
      level = l;
      break;
    }
  }
  const proctored = usable.filter((e) => e.source === 'exam').length;
  let capped = false;
  if (proctored === 0 && level > 3) {
    level = 3;
    capped = true;
  }
  if (level === 5 && proctored < 2) {
    level = 4;
    capped = true;
  }
  const last = usable.map((e) => e.taken_at).sort().pop() || null;
  const fresh = last ? ageDays(last, now) <= HALF_LIFE_DAYS : false;
  const confidence: SkillLevel['confidence'] = wSum >= 1.5 && fresh ? 'high' : wSum >= 0.6 ? 'medium' : 'low';
  return { skill_id: skillId, level, score: Math.round(score), confidence, evidence: usable.length, proctored, last_at: last, capped };
}

export function levelsOf(evidence: SkillEvidence[], now: number = Date.now()): SkillLevel[] {
  const ids = [...new Set(evidence.map((e) => e.skill_id))];
  return ids.map((id) => levelOf(id, evidence, now)).filter((x): x is SkillLevel => x !== null);
}

/** The taxonomy as the API serves it. */
export function taxonomy() {
  return {
    domains: DOMAINS.map((d) => ({
      ...d,
      skills: SKILLS.filter((s) => s.domain === d.id).map((s) => ({ id: s.id, name: s.name, tests: s.tests || [] })),
    })),
    levels: LEVEL_NAMES.map((name, level) => ({ level, name })),
    rules: {
      half_life_days: HALF_LIFE_DAYS,
      max_age_days: MAX_AGE_DAYS,
      weight_proctored: WEIGHT_PROCTORED,
      weight_practice: WEIGHT_PRACTICE,
      practice_only_max_level: 3,
      expert_needs_proctored: 2,
      bands: LEVEL_BANDS.map(([min, level]) => ({ level, min_score: min })),
    },
  };
}

/** Skills every campus recruiter tests; the student page suggests these first. */
export const CORE_PLACEMENT_SKILLS = ['quant', 'logical', 'verbal', 'dsa_problem', 'oop', 'dbms'];

/**
 * A student's own passport, straight from their attempts (no college needed):
 * levels plus up to four next tests for core skills below Good.
 * `activeSlugs` = skill-test slugs that are live, so a suggestion always opens.
 */
export function studentPassport(attempts: AttemptLike[] & { skillId?: string }[], skillById: Map<string, { slug: string; name: string }>, activeSlugs: Set<string>, now: number = Date.now()) {
  const evidence: SkillEvidence[] = [];
  for (const a of attempts as any[]) {
    const sk = skillById.get(a.skillId);
    if (sk) evidence.push(...evidenceFromAttempt(a, sk.slug, sk.name));
  }
  const levels = levelsOf(evidence, now).map((l) => ({ ...l, name: SKILL_BY_ID.get(l.skill_id)?.name || l.skill_id, domain: SKILL_BY_ID.get(l.skill_id)?.domain || null }));
  const byId = new Map(levels.map((l) => [l.skill_id, l]));
  const next = CORE_PLACEMENT_SKILLS.map((id) => {
    const def = SKILL_BY_ID.get(id)!;
    const lv = byId.get(id);
    const slug = (def.tests || []).find((t) => activeSlugs.has(t));
    if (!slug || (lv && lv.level >= 3)) return null;
    return { skill_id: id, name: def.name, test_slug: slug, reason: lv ? `${LEVEL_NAMES[lv.level]} now; Good needs ${LEVEL_BANDS.find(([, l]) => l === 3)![0]}%` : 'Not tested yet' };
  })
    .filter(Boolean)
    .slice(0, 4);
  return { levels, next, evidence_count: evidence.length };
}
