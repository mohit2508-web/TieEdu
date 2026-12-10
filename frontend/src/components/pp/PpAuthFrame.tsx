import React from 'react';
import Head from 'next/head';
import s from './pp.module.css';

/** Sign-in and set-password frame: emerald story panel + white form card. */
export const PpAuthFrame: React.FC<React.PropsWithChildren<{ title: string; heading: string; sub: string }>> = ({ title, heading, sub, children }) => (
  <div className={`${s.root} grid min-h-screen lg:grid-cols-[1.05fr_1fr]`}>
    <Head>
      <title>{`${title} · TiEEdu Prep`}</title>
      <meta name="robots" content="noindex, nofollow" />
      <meta name="theme-color" content="#0e3b2e" />
      <link rel="preload" href="/fonts/jakarta/plus-jakarta-sans-latin.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
    </Head>
    <div className="relative hidden overflow-hidden bg-[#0e3b2e] p-12 text-[#e8f2ec] lg:flex lg:flex-col">
      <LoginArt className="absolute inset-0 h-full w-full object-cover object-top" />
      {/* Keeps the heading and the stats readable over the artwork. */}
      <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-[62%] bg-gradient-to-t from-[#0e3b2e] via-[#0e3b2e]/85 to-transparent" />
      <div aria-hidden="true" className="absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-[#0e3b2e]/70 to-transparent" />
      <div className="relative flex items-center gap-2.5">
        <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#d9c36a] text-lg font-extrabold text-[#0e3b2e]">T</span>
        <span className="text-lg font-bold">TiEEdu Prep</span>
      </div>
      <div className="relative mt-auto max-w-md">
        <h2 className="text-[40px] font-extrabold leading-[1.08] tracking-[-1px]">Plan. Train. Test. Track.</h2>
        <p className="mt-4 text-lg text-[#cfe3d9]">Your company exam prep in one calm place: today&apos;s work, weekly mocks and a readiness score that shows how close you are.</p>
        <div className="mt-8 grid grid-cols-3 gap-3 text-sm">
          <div className="rounded-2xl bg-[#134a3a]/85 p-4 backdrop-blur-sm"><div className="text-2xl font-extrabold text-[#d9c36a]">12</div>weeks</div>
          <div className="rounded-2xl bg-[#134a3a]/85 p-4 backdrop-blur-sm"><div className="text-2xl font-extrabold text-[#d9c36a]">1</div>mock a week</div>
          <div className="rounded-2xl bg-[#134a3a]/85 p-4 backdrop-blur-sm"><div className="text-2xl font-extrabold text-[#d9c36a]">1</div>clear score</div>
        </div>
      </div>
    </div>
    <div className="flex flex-col justify-center px-5 py-10 sm:px-10">
      <div className="relative -mx-5 -mt-10 mb-8 h-52 overflow-hidden sm:-mx-10 lg:hidden">
        <LoginArt className="h-full w-full object-cover object-[50%_32%]" />
        <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#f4f5f1] to-transparent" />
      </div>
      <div className="mx-auto w-full max-w-[400px]">
        <div className="mb-8 flex items-center gap-2.5 lg:hidden">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#0e3b2e] text-lg font-extrabold text-[#d9c36a]">T</span>
          <span className="text-lg font-bold">TiEEdu Prep</span>
        </div>
        <h1 className="text-[30px] font-extrabold leading-tight tracking-[-0.5px]">{heading}</h1>
        <p className="mt-2 text-[15px] text-[#5c6e66]">{sub}</p>
        <div className="mt-7">{children}</div>
      </div>
    </div>
  </div>
);

/** The paper-cut journey artwork (owner-supplied, 2026-12-10): WebP with a JPEG fallback. */
export const LoginArt: React.FC<{ className?: string }> = ({ className }) => (
  <picture>
    <source srcSet="/pp/login-art.webp" type="image/webp" />
    {/* eslint-disable-next-line @next/next/no-img-element -- static decorative art, already sized for the panel */}
    <img src="/pp/login-art.jpg" alt="" aria-hidden="true" className={className} width={1200} height={1600} decoding="async" />
  </picture>
);

export const authInput = 'mt-1.5 block h-12 w-full rounded-xl border border-[#cfd8d3] bg-white px-3.5 text-[15px] text-[#10201a] focus:border-[#0e5e45] focus:outline-none focus:ring-2 focus:ring-[#cfe3d9]';
export const authButton = 'h-12 w-full rounded-[14px] bg-[#0e5e45] text-[15px] font-extrabold text-white disabled:opacity-60';
