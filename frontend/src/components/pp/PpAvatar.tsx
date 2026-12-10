import React, { useState } from 'react';
import { API_BASE_URL } from '@/lib/assetUrl';

/**
 * A student's photo, or their initials when there is none. The photo is
 * private: the default source is the signed-in student's own photo
 * (/api/pp/photo, sent with the prep cookie); staff views pass their own src.
 */
export const PpAvatar: React.FC<{ name: string; v?: string | null; size?: number; ring?: boolean; src?: string; className?: string }> = ({ name, v, size = 48, ring, src, className = '' }) => {
  const [failed, setFailed] = useState(false);
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('') || '?';
  const url = src || (v ? `${API_BASE_URL}/pp/photo?v=${encodeURIComponent(v)}` : '');
  const style: React.CSSProperties = { width: size, height: size, fontSize: Math.max(11, Math.round(size * 0.36)) };
  const ringCls = ring ? 'ring-[3px] ring-[#d9c36a]' : '';
  if (url && !failed) {
    // eslint-disable-next-line @next/next/no-img-element -- private, cookie-authenticated image; the optimizer cannot fetch it
    return <img src={url} alt={name} onError={() => setFailed(true)} style={style} className={`shrink-0 rounded-full object-cover ${ringCls} ${className}`} />;
  }
  return (
    <span aria-label={name} role="img" style={style} className={`grid shrink-0 place-items-center rounded-full bg-[#1e5c49] font-bold text-[#e8f2ec] ${ringCls} ${className}`}>
      {initials}
    </span>
  );
};
