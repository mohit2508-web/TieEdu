'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ChevronRight, ShieldCheck } from 'lucide-react';
import { API_BASE_URL, apiFetch } from '@/lib/api';
import { DOMAIN_NAMES, DOMAIN_ORDER, LEVEL_NAMES, SkillMeter } from './SkillMeter';

/**
 * The student's own placement levels (TPO_PLACEMENT_CLOUD_PLAN.md P2), shown
 * on the tieedu.in Skill Passport page: the same rules the college's
 * placement cell sees, plus the next tests that matter for campus drives.
 */
interface Level {
  skill_id: string;
  name: string;
  domain: string | null;
  level: number;
  score: number;
  confidence: string;
  proctored: number;
  capped: boolean;
}
interface Passport {
  levels: Level[];
  next: { skill_id: string; name: string; test_slug: string; reason: string }[];
  evidence_count: number;
}

export const PlacementLevels: React.FC = () => {
  const [data, setData] = useState<Passport | null>(null);

  useEffect(() => {
    apiFetch(`${API_BASE_URL}/placement/student/skills`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setData(d))
      .catch(() => undefined);
  }, []);

  if (!data) return null;
  const groups = DOMAIN_ORDER.map((d) => ({ d, rows: data.levels.filter((l) => l.domain === d) })).filter((g) => g.rows.length);

  return (
    <div className="mt-6 rounded-2xl bg-white border border-gray-200 p-6 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-base font-semibold text-gray-900 flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-link" /> Placement levels
        </h2>
        <Link href="/placement/drives" className="text-sm font-medium text-link whitespace-nowrap">
          My campus drives →
        </Link>
      </div>
      <p className="mt-1 text-sm text-gray-500">
        What your college&apos;s placement cell sees. Levels 0–5 from your tests; proctored tests on TiEEdu Exam count double, and
        practice tests alone reach Good at most.
      </p>

      {groups.length === 0 ? (
        <p className="mt-4 text-sm text-gray-500">No levels yet. Take one of the tests below to start.</p>
      ) : (
        <div className="mt-4 grid gap-x-8 gap-y-3 sm:grid-cols-2">
          {groups.map(({ d, rows }) => (
            <div key={d}>
              <p className="text-xs text-gray-500 mb-1">{DOMAIN_NAMES[d]}</p>
              {rows.map((l) => (
                <div key={l.skill_id} className="flex items-center justify-between gap-3 py-1 text-sm" title={l.capped ? 'Take this test on TiEEdu Exam (proctored) to go higher.' : undefined}>
                  <span className="truncate text-gray-900">{l.name}</span>
                  <span className="flex items-center gap-2 shrink-0">
                    <SkillMeter level={l.level} size="sm" />
                    <span className="w-16 text-right text-xs text-gray-600">{LEVEL_NAMES[l.level]}</span>
                  </span>
                </div>
              ))}
            </div>
          ))}
        </div>
      )}

      {data.next.length > 0 && (
        <div className="mt-5 border-t border-gray-100 pt-4">
          <p className="text-sm font-semibold text-gray-900">Next tests for campus drives</p>
          <div className="mt-2 space-y-2">
            {data.next.map((n) => (
              <Link
                key={n.skill_id}
                href={`/skill-test/${n.test_slug}`}
                className="flex items-center justify-between rounded-xl bg-gray-50 border border-gray-200 px-3.5 py-2.5 hover:border-signal/30 transition-colors"
              >
                <span>
                  <span className="block text-sm font-medium text-gray-900">{n.name}</span>
                  <span className="block text-xs text-gray-500">{n.reason}</span>
                </span>
                <ChevronRight className="h-4 w-4 text-gray-400" />
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
