import React from 'react';

/** Level names and domain names, same ids as backend placement/skills.ts. */
export const LEVEL_NAMES = ['Not shown', 'Basic', 'Working', 'Good', 'Strong', 'Expert'];
export const DOMAIN_NAMES: Record<string, string> = {
  aptitude: 'Aptitude',
  programming: 'Programming',
  dsa: 'DSA',
  cs_core: 'CS core',
  web: 'Web',
  data_ai: 'Data & AI',
  cloud_tools: 'Cloud & tools',
  soft: 'Communication',
};
export const DOMAIN_ORDER = Object.keys(DOMAIN_NAMES);

/** Five segments, filled up to the level. Text label beside it, so colour is never the only signal. */
export const SkillMeter: React.FC<{ level: number; size?: 'sm' | 'md' }> = ({ level, size = 'md' }) => {
  const h = size === 'sm' ? 6 : 8;
  const w = size === 'sm' ? 12 : 18;
  return (
    <span role="img" aria-label={`Level ${level} of 5, ${LEVEL_NAMES[level] || ''}`} style={{ display: 'inline-flex', gap: 3, verticalAlign: 'middle' }}>
      {[1, 2, 3, 4, 5].map((i) => (
        <i
          key={i}
          style={{
            display: 'block',
            width: w,
            height: h,
            borderRadius: 3,
            background: i <= level ? (level >= 4 ? 'var(--pc-ok, #12805c)' : 'var(--pc-t, #0e7c72)') : 'var(--pc-soft, #eef3f2)',
            boxShadow: i <= level ? 'none' : 'inset 0 0 0 1px var(--pc-line, #dfe7e5)',
          }}
        />
      ))}
    </span>
  );
};
