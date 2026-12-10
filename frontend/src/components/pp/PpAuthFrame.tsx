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
    </Head>
    <div className="relative hidden overflow-hidden bg-[#0e3b2e] p-12 text-[#e8f2ec] lg:flex lg:flex-col">
      <div aria-hidden="true" className="absolute -bottom-40 -right-32 h-[460px] w-[460px] rounded-full bg-[#0e5e45]" />
      <div aria-hidden="true" className="absolute -bottom-16 right-24 h-[220px] w-[220px] rounded-full bg-[#d9c36a] opacity-20" />
      <div className="relative flex items-center gap-2.5">
        <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#d9c36a] text-lg font-extrabold text-[#0e3b2e]">T</span>
        <span className="text-lg font-bold">TiEEdu Prep</span>
      </div>
      <div className="relative mt-auto max-w-md">
        <h2 className="text-[40px] font-extrabold leading-[1.08] tracking-[-1px]">Plan. Train. Test. Track.</h2>
        <p className="mt-4 text-lg text-[#cfe3d9]">Your company exam prep in one calm place: today&apos;s work, weekly mocks and a readiness score that shows how close you are.</p>
        <div className="mt-8 grid grid-cols-3 gap-3 text-sm">
          <div className="rounded-2xl bg-[#134a3a] p-4"><div className="text-2xl font-extrabold text-[#d9c36a]">12</div>weeks</div>
          <div className="rounded-2xl bg-[#134a3a] p-4"><div className="text-2xl font-extrabold text-[#d9c36a]">1</div>mock a week</div>
          <div className="rounded-2xl bg-[#134a3a] p-4"><div className="text-2xl font-extrabold text-[#d9c36a]">1</div>clear score</div>
        </div>
      </div>
    </div>
    <div className="flex flex-col justify-center px-5 py-10 sm:px-10">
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

export const authInput = 'mt-1.5 block h-12 w-full rounded-xl border border-[#cfd8d3] bg-white px-3.5 text-[15px] text-[#10201a] focus:border-[#0e5e45] focus:outline-none focus:ring-2 focus:ring-[#cfe3d9]';
export const authButton = 'h-12 w-full rounded-[14px] bg-[#0e5e45] text-[15px] font-extrabold text-white disabled:opacity-60';
