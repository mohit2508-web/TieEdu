// Hand-written parts of the TiEEdu Book. Everything feature-level comes from the atlas;
// this file holds the story, the glossary and the team appendix.
// Facts: Phase 0 audit (docs/everything/PHASE0_AUDIT.md) and the about page. No invented numbers.

// The story, the method and the glossary live in frontend/src/lib/atlas/bookContent.ts,
// shared with the designed flipbook; loadAtlas compiles it.
import { loadAtlas } from './loadAtlas.mjs';

export const { intro, method, glossary } = loadAtlas();

// ---------------------------------------------------------------------------
// Team edition only.
// ---------------------------------------------------------------------------

/** Admin panel tabs, from docs/TieEdu_Sitemap_Complete.xlsx (4 Nov 2026). */
export const adminTabs = [
  ['Home', 'Dashboard', 'Today’s numbers and what needs attention'],
  ['Home', 'Analytics', 'Traffic, signups, conversions'],
  ['Students', 'Users & access', 'Student accounts and roles'],
  ['Students', 'Certificates', 'Issued certificates'],
  ['Students', 'XP ledger', 'XP points history'],
  ['Students', 'Guarantee claims', 'Accuracy guarantee claims'],
  ['Sales', 'Orders', 'All orders'],
  ['Sales', 'Payment verify', 'Manual payment verification'],
  ['Sales', 'Coupons & pricing', 'Coupons and course prices'],
  ['Content', 'Companies', 'Company hub manager'],
  ['Content', '3T status', 'Plan · Train · Test · Track status per company'],
  ['Content', 'Company content', 'Company page content'],
  ['Content', 'Pack editor', 'Prep pack editor'],
  ['Content', 'Courses', 'Course builder'],
  ['Content', 'Skill tests', 'Skill test question banks'],
  ['Content', 'Feed (Drops)', 'Feed posts'],
  ['Practice', 'Mock drives', 'Mock drive setup'],
  ['Practice', 'Candidate reports', 'Candidate reports'],
  ['Practice', 'Offer wall', 'Offer wall moderation'],
  ['Practice', 'Recruiters', 'Recruiter verification'],
  ['Messaging', 'Support inbox', 'Support tickets'],
  ['Messaging', 'Email', 'Email campaigns'],
  ['Messaging', 'App notifications', 'Push notifications'],
  ['Messaging', 'Broadcast', 'Broadcast messages'],
  ['Messaging', 'Message log', 'Sent message history'],
  ['Settings', 'Site settings', 'Site-wide settings'],
  ['Settings', 'Experiments', 'A/B experiments'],
];

/** Admin areas added after that sheet (from the API mounts in backend/src/server.ts). */
export const adminAdded = [
  'Store and TiE Coins',
  'Practice (DSA sheet, company sets, tests)',
  'Festival sales',
  'Placement drives and college requests',
  'Devices and client error log',
];

/** Fellowship HQ (/hq) — built on branch feat/fellowship-hq, not deployed on 24 Nov 2026. */
export const hqModules = [
  ['Approvals', 'Items waiting for a decision'],
  ['Audit log', 'Who changed what, and when'],
  ['Question bank', 'Questions and test blueprints'],
  ['Claims', 'Fellowship claims to review'],
  ['Colleges', 'Partner colleges, check-in screen'],
  ['Employers', 'Hiring partners and Demo Day'],
  ['Finance', 'Fees, payments and payouts'],
  ['People', 'Fellows and staff'],
  ['Sales', 'College CRM, proposals, MoU, sequences'],
  ['Support', 'Support desk'],
  ['Tasks', 'Team task list'],
  ['Team', 'Roles and access'],
];
