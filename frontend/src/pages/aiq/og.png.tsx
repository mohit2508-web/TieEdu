import fs from 'fs';
import path from 'path';
import React from 'react';
import type { GetServerSideProps } from 'next';
import { ImageResponse } from 'next/og';
import { AIQ_OG_SIZE, AiqOgCard } from '@/lib/aiqOgCard';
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

let assets: { logo: string; fonts: { name: string; data: Buffer; weight: 600 | 800; style: 'normal' }[] } | null = null;
function loadAssets() {
  if (assets) return assets;
  const root = process.cwd();
  const font = (file: string) => fs.readFileSync(path.join(root, 'node_modules/@fontsource/poppins/files', file));
  const logo = fs.readFileSync(path.join(root, 'public/logo.svg')).toString('base64');
  assets = {
    logo: `data:image/svg+xml;base64,${logo}`,
    fonts: [
      { name: 'Poppins', data: font('poppins-latin-800-normal.woff'), weight: 800, style: 'normal' },
      { name: 'Poppins', data: font('poppins-latin-600-normal.woff'), weight: 600, style: 'normal' },
      // The ₹ sign is only in the Devanagari subset; a separate family name makes satori fall back to it.
      { name: 'PoppinsRupee', data: font('poppins-devanagari-600-normal.woff'), weight: 600, style: 'normal' },
    ],
  };
  return assets;
}

// One institution link is shared to thousands of chats; draw each card once.
const rendered = new Map<string, Buffer>();
const MAX_CACHED = 300;

export const getServerSideProps: GetServerSideProps = async ({ res, query }) => {
  try {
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
