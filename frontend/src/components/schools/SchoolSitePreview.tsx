import React, { useState } from 'react';
import { cn } from '@/lib/cn';

/**
 * "See your school's website in 10 seconds" (plan §14 G18, section S2c): the
 * visitor types their school's name and picks a colour, and a sample home page
 * redraws with it. Nothing leaves the browser. The numbers are sample data.
 */

const COLOURS = [
  { id: '#7A1F2B', name: 'Maroon' },
  { id: '#1F4E5F', name: 'Teal' },
  { id: '#2F5D3A', name: 'Green' },
  { id: '#3B2A6B', name: 'Purple' },
  { id: '#1E3A8A', name: 'Navy' },
];

function Crest({ colour, size = 34 }: { colour: string; size?: number }) {
  return (
    <svg width={size} height={size * 1.1} viewBox="0 0 52 58" aria-hidden>
      <path d="M26 2 L49 10 V30 C49 44 38 52 26 56 C14 52 3 44 3 30 V10 Z" fill={colour} />
      <circle cx="26" cy="31" r="9" fill="#F2C66D" />
      <path d="M12 31 H40" stroke="#FFFDF8" strokeWidth="2" />
    </svg>
  );
}

function Campus({ colour }: { colour: string }) {
  return (
    <svg viewBox="0 0 600 400" className="h-full w-full" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Illustration of a school campus">
      <rect width="600" height="400" fill="#F6EBD7" />
      <circle cx="480" cy="80" r="40" fill="#F2C66D" />
      <path d="M0 300 C150 280 300 296 600 284 V400 H0 Z" fill="#DCCBA8" />
      <rect x="70" y="170" width="460" height="140" fill="#FFFDF8" stroke="#221B16" strokeWidth="2" />
      <rect x="70" y="158" width="460" height="16" fill={colour} />
      <rect x="250" y="100" width="100" height="210" fill="#FFFDF8" stroke="#221B16" strokeWidth="2" />
      <path d="M240 102 L300 54 L360 102 Z" fill={colour} stroke="#221B16" strokeWidth="2" />
      <circle cx="300" cy="138" r="20" fill="#FBF7EF" stroke="#221B16" strokeWidth="2" />
      <path d="M300 138 V126 M300 138 L309 143" stroke="#221B16" strokeWidth="2.5" strokeLinecap="round" />
      <rect x="278" y="250" width="44" height="60" rx="22" fill={colour} />
      <g fill="#CFE0E6" stroke="#221B16" strokeWidth="1.5">
        {[100, 160, 406, 466].map((x) => (
          <React.Fragment key={x}>
            <rect x={x} y="196" width="34" height="34" />
            <rect x={x} y="250" width="34" height="34" />
          </React.Fragment>
        ))}
      </g>
      <circle cx="40" cy="280" r="32" fill="#3F6B4A" />
      <circle cx="566" cy="276" r="28" fill="#3F6B4A" />
    </svg>
  );
}

export function SchoolSitePreview() {
  const [name, setName] = useState('');
  const [colour, setColour] = useState(COLOURS[0].id);
  const school = name.trim() || 'Your School Name';
  const host = (name.trim() || 'yourschool').toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 24) || 'yourschool';

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end gap-4 rounded-[22px] border border-[#E7DDCB] bg-[#FFFDF8] p-4 sm:p-5">
        <label className="flex min-w-[220px] flex-1 flex-col gap-1.5 text-sm font-semibold text-[#16201B]">
          Type your school’s name
          <input
            value={name}
            onChange={(e) => setName(e.target.value.slice(0, 48))}
            placeholder="e.g. Green Valley Public School"
            className="rounded-xl border border-[#D8CDB8] bg-[#FFFFFF] px-3.5 py-3 text-[15px] font-normal outline-none focus:border-[#0E4D3C] focus:ring-2 focus:ring-[#0E4D3C]/20"
            data-testid="site-preview-name"
          />
        </label>
        <fieldset className="flex flex-col gap-1.5">
          <legend className="mb-1.5 text-sm font-semibold text-[#16201B]">School colour</legend>
          <div className="flex gap-2">
            {COLOURS.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setColour(c.id)}
                aria-pressed={colour === c.id}
                aria-label={c.name}
                className={cn('h-11 w-11 rounded-full border-2 transition', colour === c.id ? 'scale-110 border-[#16201B]' : 'border-transparent')}
                style={{ background: c.id }}
              />
            ))}
          </div>
        </fieldset>
      </div>

      {/* browser frame */}
      <div className="overflow-hidden rounded-[22px] border border-[#D8CDB8] bg-[#FFFFFF] shadow-[0_40px_80px_-40px_rgba(22,32,27,.55)]">
        <div className="flex items-center gap-3 border-b border-[#ECE4D6] bg-[#F4EFE6] px-4 py-2.5">
          <span className="flex gap-1.5" aria-hidden>
            <span className="h-2.5 w-2.5 rounded-full bg-[#E0A39B]" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#F2C66D]" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#9DBE95]" />
          </span>
          <span className="min-w-0 flex-1 truncate rounded-full bg-[#FFFFFF] px-4 py-1 text-center text-xs text-[#4F5A54]">{host}.tieedu.in</span>
          <span className="hidden rounded-full bg-[#16201B] px-2.5 py-1 text-[10px] font-bold tracking-wider text-[#F2C66D] sm:inline">SAMPLE</span>
        </div>
        <div className="bg-[#FBF7EF] text-[#221B16]" data-testid="site-preview">
          <div className="flex items-center justify-between gap-3 border-b border-[#E9DFCF] bg-[#FFFDF8] px-4 py-3 sm:px-6">
            <span className="flex min-w-0 items-center gap-2.5">
              <Crest colour={colour} />
              <span className="flex min-w-0 flex-col">
                <span className="truncate font-serif text-[15px] font-bold sm:text-[18px]">{school}</span>
                <span className="text-[10px] text-[#5E544B] sm:text-[11px]">CBSE · Nursery to Class 12</span>
              </span>
            </span>
            <span className="hidden gap-4 text-[12px] font-medium lg:flex" aria-hidden>
              <span>Home</span>
              <span style={{ color: colour }} className="font-bold">
                AI Lab
              </span>
              <span>Admissions</span>
              <span>Gallery</span>
            </span>
            <span className="shrink-0 rounded-full px-3 py-1.5 text-[11px] font-semibold text-[#FFFDF8] sm:text-[12px]" style={{ background: colour }}>
              Enquire now
            </span>
          </div>
          <div className="bg-[#F2C66D] px-4 py-1.5 text-[11px] font-semibold sm:px-6 sm:text-[12px]">Admissions open · Campus visits every Saturday · Free AI workshop for children</div>
          <div className="grid items-center gap-6 px-4 py-7 sm:px-6 md:grid-cols-2 md:py-9">
            <div className="flex flex-col gap-3">
              <span className="text-[10px] font-bold tracking-[0.16em] sm:text-[11px]" style={{ color: colour }}>
                AN AI-READY SCHOOL
              </span>
              <span className="font-serif text-[26px] font-semibold leading-[1.08] sm:text-[34px]">Where young minds learn to build the future.</span>
              <span className="text-[13px] leading-relaxed text-[#5E544B] sm:text-[14px]">Strong values, caring teachers and an AI Lab where every child from Class 3 to 12 builds real AI helpers.</span>
              <span className="flex flex-wrap gap-2 pt-1">
                <span className="rounded-full px-4 py-2 text-[12px] font-semibold text-[#FFFDF8]" style={{ background: colour }}>
                  Book a campus visit
                </span>
                <span className="rounded-full border border-[#221B16] px-4 py-2 text-[12px] font-semibold">Prospectus</span>
              </span>
            </div>
            <div className="relative">
              <div className="aspect-[3/2] overflow-hidden rounded-2xl border border-[#E9DFCF]">
                <Campus colour={colour} />
              </div>
              <span className="absolute -bottom-3 left-3 rounded-xl border border-[#E9DFCF] bg-[#FFFDF8] px-3 py-2 text-[11px] font-bold shadow-lg">AI Lab live · 1,248 agents built · sample</span>
            </div>
          </div>
          <div className="grid gap-3 px-4 pb-6 pt-2 sm:grid-cols-3 sm:px-6" aria-hidden>
            {['Admission enquiry', 'Top builders this week', 'News & events'].map((t, i) => (
              <span key={t} className="flex flex-col gap-1.5 rounded-xl border border-[#E9DFCF] bg-[#FFFDF8] p-3">
                <span className="text-[12px] font-bold">{t}</span>
                <span className="h-1.5 w-4/5 rounded-full bg-[#EADFCC]" />
                <span className="h-1.5 w-3/5 rounded-full bg-[#EADFCC]" />
                {i === 1 && <span className="h-1.5 w-2/5 rounded-full" style={{ background: colour, opacity: 0.6 }} />}
              </span>
            ))}
          </div>
        </div>
      </div>
      <p className="text-sm text-[#4F5A54]">Sample design with sample numbers. Your website uses your logo, your photos and your real AI Lab numbers. Nothing you type here is saved.</p>
    </div>
  );
}
