import React from 'react';

/**
 * Certificate design B, "Modern credential" (chosen 2026-12-15): a teal side
 * panel with the mark, a seal, the QR and the credential ID; a white body with
 * the name, the course, hours / score / date, skills and the signatures.
 *
 * Drawn at its real size (A4 landscape, 1123×794 CSS px) and scaled to fit
 * `width`, so the preview on the course page, the verify page and the PDF
 * all show the same layout.
 */
export interface CertificateBProps {
  width: number;
  name: string;
  courseTitle: string;
  /** e.g. "11 hours" */
  hours?: string | null;
  /** e.g. "86%" */
  score?: string | null;
  /** e.g. "15 Dec 2026" */
  issued?: string | null;
  skills?: string[];
  /** `id`: an author whose signature we hold; `organisation`: draw the name as a handwritten mark. */
  signers?: CertificateSigner[];
  credentialId?: string | null;
  summary?: string;
  tier?: string;
}

export interface CertificateSigner {
  id?: string;
  name: string;
  role: string;
  organisation?: boolean;
}

/** Signatures supplied by authors for their certificates (public/signatures). */
const SIGNATURE_URLS: Record<string, string> = {
  'inst-purandar-sengupta': '/signatures/inst-purandar-sengupta.png',
};

const W = 1123;
const H = 794;

const sealPoints = (() => {
  const pts: string[] = [];
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    const r = i % 2 === 0 ? 70 : 62;
    pts.push(`${(75 + r * Math.cos(a)).toFixed(1)},${(75 + r * Math.sin(a)).toFixed(1)}`);
  }
  return pts.join(' ');
})();

/** A decorative QR-like grid for previews; the real PDF carries a real QR. */
const QR_BITS = '111111101100000101101110101101110101100000101111111101000000100110101011011100110';

export const CertificateB: React.FC<CertificateBProps> = ({
  width,
  name,
  courseTitle,
  hours,
  score,
  issued,
  skills = [],
  signers = [],
  credentialId,
  summary = 'successfully completed every lesson, module test and the final assessment of the professional course',
  tier = 'Professional Certificate',
}) => {
  const scale = width / W;
  const arcId = React.useId().replace(/:/g, '');
  const stats = [
    hours ? { v: hours, k: 'of learning' } : null,
    score ? { v: score, k: 'final assessment' } : null,
    issued ? { v: issued, k: 'date of issue' } : null,
  ].filter(Boolean) as { v: string; k: string }[];

  return (
    <div
      role="img"
      aria-label={`${tier} for ${name}: ${courseTitle}`}
      style={{ width, height: H * scale }}
      className="overflow-hidden border border-[var(--border-subtle)] bg-white shadow-[0_24px_50px_rgb(var(--rgb-shadow)/0.16)]"
    >
      <div
        aria-hidden="true"
        style={{ width: W, height: H, transform: `scale(${scale})`, transformOrigin: '0 0' }}
        className="flex bg-white text-left font-sans text-[#2A1E14]"
      >
        <div className="relative flex w-[340px] flex-none flex-col justify-between overflow-hidden bg-[#0B4F4A] px-10 pb-11 pt-[52px] text-[#FFF8EE]">
          <svg width="340" height="794" viewBox="0 0 340 794" className="absolute inset-0">
            {[160, 210, 260, 310].map((r, i) => (
              <circle key={r} cx="300" cy="120" r={r} fill="none" stroke="#FFF8EE" strokeOpacity={0.07 - i * 0.01} />
            ))}
          </svg>
          <div className="relative flex flex-col gap-[22px]">
            <span className="font-display text-[34px] font-bold tracking-[-0.02em]">TiEEdu</span>
            <div className="flex flex-col gap-1">
              <span className="font-display text-[17px] font-semibold text-[#FFC861]">{tier}</span>
              <span className="text-base text-[#A9CFC9]">{courseTitle}</span>
            </div>
          </div>
          <svg width="160" height="160" viewBox="0 0 150 150" className="relative self-center">
            <polygon points={sealPoints} fill="#C9962E" />
            <circle cx="75" cy="75" r="56" fill="#E2B652" />
            <circle cx="75" cy="75" r="50" fill="none" stroke="#8A6418" strokeWidth="1" />
            <circle cx="75" cy="75" r="34" fill="none" stroke="#8A6418" strokeWidth="0.8" />
            <path id={arcId} d="M 75 75 m -42 0 a 42 42 0 1 1 84 0 a 42 42 0 1 1 -84 0" fill="none" />
            <text fontFamily="Poppins, sans-serif" fontSize="9.5" fontWeight="600" fill="#5A400C" letterSpacing="1.6">
              <textPath href={`#${arcId}`}>TIEEDU · VERIFIED CREDENTIAL ·</textPath>
            </text>
            <text x="75" y="74" textAnchor="middle" fontFamily="Georgia, serif" fontSize="16" fontWeight="600" fill="#5A400C">TiEEdu</text>
            <text x="75" y="89" textAnchor="middle" fontFamily="Mukta, sans-serif" fontSize="10" fill="#5A400C">Verified</text>
          </svg>
          <div className="relative flex items-end gap-3.5">
            <div className="grid h-[92px] w-[92px] flex-none grid-cols-9 gap-px rounded-md bg-white p-1.5">
              {QR_BITS.split('').map((b, i) => (
                <span key={i} style={{ background: b === '1' ? '#2A1E14' : '#FFFFFF' }} />
              ))}
            </div>
            <div className="flex flex-col gap-1 text-sm text-[#A9CFC9]">
              <span>Credential ID</span>
              <strong className="font-display text-sm font-semibold text-[#FFF8EE]">{credentialId || 'TIEEDU-2026-XXXXXXXX'}</strong>
              <span>Scan or visit tieedu.in/verify</span>
            </div>
          </div>
        </div>
        <div className="relative flex flex-1 flex-col justify-between px-[70px] pb-[52px] pt-16">
          <div className="pointer-events-none absolute inset-[22px] border border-[#E8DFD0]" />
          <div className="relative flex flex-col gap-2.5">
            <span className="text-lg text-[#6B5B4B]">This certifies that</span>
            <span className="font-publisher text-[64px] font-semibold leading-[1.05] text-[#0B4F4A]">{name}</span>
            <span className="mt-1.5 text-lg text-[#54463A]">{summary}</span>
            <span className="font-display text-[32px] font-bold leading-[1.2]">{courseTitle}</span>
            {stats.length > 0 && (
              <div className="mt-3.5 flex gap-10">
                {stats.map((s) => (
                  <div key={s.k}>
                    <strong className="font-display text-[22px] font-semibold">{s.v}</strong>
                    <div className="text-[15px] text-[#6B5B4B]">{s.k}</div>
                  </div>
                ))}
              </div>
            )}
            {skills.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2">
                {skills.slice(0, 6).map((s) => (
                  <span key={s} className="rounded-full border border-[#0B4F4A] px-3.5 py-1.5 text-[15px] text-[#0B4F4A]">
                    {s}
                  </span>
                ))}
              </div>
            )}
          </div>
          {signers.length > 0 && (
            <div className="relative grid grid-cols-3 items-end gap-7">
              {signers.slice(0, 3).map((g) => (
                <div key={g.name} className="flex flex-col gap-0.5">
                  <span className="flex h-[46px] items-end" aria-hidden>
                    {g.id && SIGNATURE_URLS[g.id] ? (
                      // eslint-disable-next-line @next/next/no-img-element -- fixed-size signature inside a scaled certificate
                      <img src={SIGNATURE_URLS[g.id]} alt="" className="max-h-[42px] w-auto max-w-full" />
                    ) : g.organisation ? (
                      <span className="pl-1 text-[34px] leading-none text-[#0B4F4A]" style={{ fontFamily: 'var(--font-signature)' }}>
                        {g.name}
                      </span>
                    ) : null}
                  </span>
                  <strong className="border-t border-[#2A1E14] pt-1.5 font-display text-[15px] font-semibold">{g.name}</strong>
                  <span className="text-sm text-[#6B5B4B]">{g.role}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

/** Certificate B scaled to the width of its container (max `maxWidth`). */
export const CertificateBFit: React.FC<Omit<CertificateBProps, 'width'> & { maxWidth?: number }> = ({ maxWidth = 760, ...rest }) => {
  const box = React.useRef<HTMLDivElement>(null);
  const [w, setW] = React.useState(0);
  React.useEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => setW(Math.min(maxWidth, el.clientWidth));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [maxWidth]);
  return (
    <div ref={box} className="w-full" style={{ maxWidth }}>
      {w > 0 ? <CertificateB width={w} {...rest} /> : <div style={{ aspectRatio: `${W} / ${H}` }} />}
    </div>
  );
};

/**
 * LinkedIn's "Add to profile" link for a certificate, prefilled with the
 * course, TiEEdu as issuer, the issue month and the verify page.
 */
export const linkedInAddUrl = (
  cert: { serial: string; issued_at: string; verification_url: string },
  courseTitle: string
): string => {
  const d = new Date(cert.issued_at);
  const q = new URLSearchParams({
    startTask: 'CERTIFICATION_NAME',
    name: courseTitle,
    organizationName: 'TiEEdu',
    issueYear: String(d.getFullYear()),
    issueMonth: String(d.getMonth() + 1),
    certUrl: cert.verification_url,
    certId: cert.serial,
  });
  return `https://www.linkedin.com/profile/add?${q.toString()}`;
};
