/**
 * Claims checker (FELLOWSHIP_PORTAL_PLAN.md §7.4, Gap doc "Guarantee ladder").
 *
 * Every outbound word about the Fellowship (emails, campaign sends, landing
 * pages, proposals, MoU free text, WhatsApp templates) passes through
 * `checkClaims` before it can be sent or published.
 *
 *   blocked  -> a Level-4 promise (job, placement, earning, "no interview").
 *               Cannot be sent. No override exists.
 *   warned   -> needs a second person: an outcome percentage, the bare word
 *               "guarantee", superlatives, scarcity pressure, or a blocked
 *               phrase that sits in a negation ("we never promise a
 *               guaranteed job"), which is usually honest copy but is checked
 *               by a human because a regex cannot read intent.
 *   clear    -> nothing found.
 *
 * Pure: no I/O, so it is unit-tested in the normal chain and can run in the
 * browser later for live feedback.
 */

export type ClaimSeverity = 'blocked' | 'warned';

export interface ClaimFinding {
  rule: string;
  severity: ClaimSeverity;
  match: string;
  index: number;
  message: string;
}

export interface ClaimsResult {
  status: 'clear' | 'needs_approval' | 'blocked';
  blocked: ClaimFinding[];
  warnings: ClaimFinding[];
}

interface Rule {
  id: string;
  severity: ClaimSeverity;
  re: RegExp;
  message: string;
}

const PROMISE_OBJECT = '(?:jobs?|placements?|offers?|employment|internships?|salar(?:y|ies)|income|earnings?|hiring|naukri)';

const RULES: Rule[] = [
  {
    id: 'guaranteed-outcome',
    severity: 'blocked',
    re: new RegExp(`\\bguarantee(?:d|s)?\\s+(?:an?\\s+|the\\s+|your\\s+)?${PROMISE_OBJECT}\\b`, 'gi'),
    message: 'Promises a job, placement or earning. Outcomes depend on employers; we never guarantee them.',
  },
  {
    id: 'outcome-guaranteed',
    severity: 'blocked',
    re: new RegExp(`\\b${PROMISE_OBJECT}\\s+(?:is\\s+|are\\s+|will\\s+be\\s+)?(?:guaranteed|assured|certain|pakk[ai])\\b`, 'gi'),
    message: 'States an outcome as certain. Use the published outcome numbers instead.',
  },
  {
    id: 'outcome-guarantee-noun',
    severity: 'blocked',
    re: new RegExp(`\\b${PROMISE_OBJECT}\\s+guarantee\\b`, 'gi'),
    message: 'A "job guarantee" or "placement guarantee" is a promise we cannot keep.',
  },
  {
    id: 'hundred-percent',
    severity: 'blocked',
    re: /\b100\s*(?:%|percent|per\s*cent)\s*(?:placements?|placed|jobs?|employment|hiring|selection)\b/gi,
    message: '"100% placement" is a guarantee in different words.',
  },
  {
    id: 'assured',
    severity: 'blocked',
    re: new RegExp(`\\bassured\\s+${PROMISE_OBJECT}\\b`, 'gi'),
    message: 'An "assured" job or salary is a guarantee in different words.',
  },
  {
    id: 'no-interview',
    severity: 'blocked',
    re: /\bno\s+(?:further\s+|additional\s+)?interviews?\b|\bwithout\s+(?:an?\s+)?interviews?\b/gi,
    message: 'Hiring without interviews is the employer’s decision, not ours to promise.',
  },
  {
    id: 'earn-from-day-one',
    severity: 'blocked',
    re: /\bearn(?:ing|ings)?\s+from\s+(?:day\s+(?:one|1)|the\s+first\s+day|graduation(?:\s+day)?)\b/gi,
    message: 'Promises earnings at a fixed time. Earnings depend on clients and employers.',
  },
  {
    id: 'earning-figure',
    severity: 'blocked',
    re: /\b(?:you\s+will|you'll|you\s+can|students?\s+will|fellows?\s+will|they\s+will)\s+(?:earn|get|make|receive|take\s+home)\b[^.!?\n]{0,48}?(?:₹|rs\.?\s?\d|inr\b|\d+(?:\.\d+)?\s*(?:lpa|lakh|lakhs|k\b|crore))/gi,
    message: 'Names an earning or salary figure as a promise.',
  },
  {
    id: 'hindi-guarantee',
    severity: 'blocked',
    re: /(?:नौकरी|प्लेसमेंट|जॉब)\s*(?:की\s*)?(?:गारंटी|पक्की|पक्का)/g,
    message: 'Promises a job or placement (Hindi wording).',
  },
  {
    id: 'outcome-percentage',
    severity: 'warned',
    re: /\b\d{1,3}(?:\.\d+)?\s*(?:%|percent\b|per\s*cent\b)[^.!?\n]{0,40}?\b(?:placed|placements?|hired|offers?|jobs?|certified|salar(?:y|ies)|earn\w*|selected)\b|\b(?:placed|placements?|hired|offers?|jobs?|certified|selected)\b[^.!?\n]{0,30}?\b\d{1,3}(?:\.\d+)?\s*(?:%|percent\b|per\s*cent\b)/gi,
    message: 'An outcome percentage must match the published outcomes page and link to it.',
  },
  {
    id: 'bare-guarantee',
    severity: 'warned',
    re: /\bguarantee(?:d|s)?\b|गारंटी/gi,
    message: '"Guarantee" is allowed only for Level-1 promises (things we fully control). Check which one this is.',
  },
  {
    id: 'superlative',
    severity: 'warned',
    re: /\b(?:best|no\.?\s?1|number\s+one|#\s?1|top[-\s]ranked|india's\s+(?:best|largest|leading))\b/gi,
    message: 'Superlatives need evidence we can show.',
  },
  {
    id: 'scarcity',
    severity: 'warned',
    re: /\b(?:only\s+\d+\s+seats?|limited\s+seats?|last\s+chance|hurry|seats?\s+(?:are\s+)?filling\s+fast|few\s+seats?\s+left)\b/gi,
    message: 'Scarcity pressure must be true (a real seat count from the portal).',
  },
];

const NEGATION = /\b(?:no|not|never|don't|do\s+not|doesn't|does\s+not|cannot|can't|won't|will\s+not|without\s+any|nor)\b[^.!?\n]{0,40}$/i;

/** True when the 60 characters before `index` negate what follows. */
function isNegated(text: string, index: number): boolean {
  const before = text.slice(Math.max(0, index - 60), index);
  return NEGATION.test(before);
}

export function checkClaims(input: string): ClaimsResult {
  const text = String(input || '');
  const blocked: ClaimFinding[] = [];
  const warnings: ClaimFinding[] = [];
  /** Spans already reported as blocked, so a bare "guarantee" inside them is not reported twice. */
  const blockedSpans: Array<[number, number]> = [];

  for (const rule of RULES) {
    rule.re.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = rule.re.exec(text)) !== null) {
      if (m[0].length === 0) {
        rule.re.lastIndex++;
        continue;
      }
      const index = m.index;
      const end = index + m[0].length;
      // "no interview" is itself a negation phrase, so it is never downgraded by one.
      if (rule.severity === 'blocked' && rule.id !== 'no-interview' && isNegated(text, index)) {
        warnings.push({
          rule: `${rule.id}:negated`,
          severity: 'warned',
          match: m[0],
          index,
          message: `Looks like honest copy ("we do not promise…"), but a person must confirm: ${rule.message}`,
        });
        blockedSpans.push([index, end]);
        continue;
      }
      if (rule.severity === 'warned' && blockedSpans.some(([a, b]) => index >= a && index < b)) continue;
      const finding: ClaimFinding = { rule: rule.id, severity: rule.severity, match: m[0], index, message: rule.message };
      if (rule.severity === 'blocked') {
        blocked.push(finding);
        blockedSpans.push([index, end]);
      } else {
        warnings.push(finding);
      }
    }
  }

  blocked.sort((a, b) => a.index - b.index);
  warnings.sort((a, b) => a.index - b.index);
  const status = blocked.length ? 'blocked' : warnings.length ? 'needs_approval' : 'clear';
  return { status, blocked, warnings };
}

/** Rule ids, exported for the HQ "what does the checker look for" panel and tests. */
export const CLAIM_RULES = RULES.map((r) => ({ id: r.id, severity: r.severity, message: r.message }));
