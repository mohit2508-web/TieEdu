import fs from 'fs';
import path from 'path';
import React from 'react';
import type { GetServerSideProps } from 'next';
import { ImageResponse } from 'next/og';
import { AIQ_OG_SIZE, AiqOgCard, AiqResultOgCard } from '@/lib/aiqOgCard';
import { serverApiBase } from '@/lib/companyPagesApi';
import { bandById } from '@/lib/aiqScale';
import { inviteLine, lookupInvite } from '@/lib/aiqInvite';

/**
 * GET /aiq/og.png?inst=CODE | ?ref=CODE: the link-preview image for invite
 * links (AIQ_NEXT_LEVEL_PLAN.md §0.2). This is a page route, not `pages/api`,
 * because `/api/*` is proxied to the backend.
 *
 * A referral names the inviter only when they are an adult who shows their name
 * (the backend decides, see `inviterFirstName`). Otherwise the card falls back
 * to the institution, then to the default card. Any failure redirects to the
 * static card, so a preview always has a picture.
 */
export default function AiqOgImage() {
  return null;
}

const FALLBACK = '/aiq/og-card.png';

let assets: { logo: string; fonts: { name: string; data: Buffer; weight: 400 | 500 | 600; style: 'normal' }[] } | null = null;
function loadAssets() {
  if (assets) return assets;
  const root = process.cwd();
  const file = (pkg: string, f: string) => fs.readFileSync(path.join(root, 'node_modules/@fontsource', pkg, 'files', f));
  const logo = fs.readFileSync(path.join(root, 'public/logo.svg')).toString('base64');
  assets = {
    logo: `data:image/svg+xml;base64,${logo}`,
    fonts: [
      { name: 'Tasa', data: file('tasa-orbiter', 'tasa-orbiter-latin-400-normal.woff'), weight: 400, style: 'normal' },
      { name: 'InterTight', data: file('inter-tight', 'inter-tight-latin-500-normal.woff'), weight: 500, style: 'normal' },
      { name: 'InterTight', data: file('inter-tight', 'inter-tight-latin-600-normal.woff'), weight: 600, style: 'normal' },
      // The ₹ sign lives in the latin-ext subset; a separate family name makes satori fall back to it.
      { name: 'InterTightExt', data: file('inter-tight', 'inter-tight-latin-ext-600-normal.woff'), weight: 600, style: 'normal' },
    ],
  };
  return assets;
}

// One institution link is shared to thousands of chats; draw each card once.
const rendered = new Map<string, Buffer>();
const MAX_CACHED = 300;

/** A public result (?r=CODE), or null when it is not public. */
async function publicResult(codeIn: unknown): Promise<any | null> {
  const code = String(Array.isArray(codeIn) ? codeIn[0] : codeIn ?? '').trim().toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 24);
  if (!code) return null;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 1500);
  try {
    const r = await fetch(`${serverApiBase()}/aiq/r/${encodeURIComponent(code)}`, { signal: ctrl.signal });
    return r.ok ? await r.json() : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export const getServerSideProps: GetServerSideProps = async ({ res, query }) => {
  try {
    if (query.r) {
      // A result card changes when the result changes, so it is not memoised here.
      const pr = await publicResult(query.r);
      if (pr) {
        const { logo, fonts } = loadAssets();
        const band = bandById(pr.band);
        const image = new ImageResponse(
          <AiqResultOgCard logoSrc={logo} name={pr.name} institution={pr.institution} score={pr.score} maxScore={pr.max_score}
            bandName={band?.name || ''} bandColor={band?.color || '#305EFF'} rankNational={pr.rank_national} topPercent={pr.top_percent} />,
          { ...AIQ_OG_SIZE, fonts }
        );
        res.setHeader('Content-Type', 'image/png');
        res.setHeader('Cache-Control', 'public, max-age=600');
        res.end(Buffer.from(await image.arrayBuffer()));
        return { props: {} };
      }
    }
    const invite = inviteLine(await lookupInvite(query));
    let png = rendered.get(invite);
    if (!png) {
      const { logo, fonts } = loadAssets();
      const image = new ImageResponse(<AiqOgCard logoSrc={logo} invite={invite} />, { ...AIQ_OG_SIZE, fonts });
      png = Buffer.from(await image.arrayBuffer());
      if (rendered.size >= MAX_CACHED) rendered.delete(rendered.keys().next().value as string);
      rendered.set(invite, png);
    }
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400');
    res.end(png);
  } catch (e) {
    console.error('[aiq og]', e);
    res.statusCode = 302;
    res.setHeader('Location', FALLBACK);
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.end();
  }
  return { props: {} };
};
