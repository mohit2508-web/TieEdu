/**
 * Agent Playground design language: block categories (AGENTIC_PLAYGROUND_PLAN.md §3.2).
 *
 * Each category has one fill per theme and the text colour that sits on it.
 * Fills are drawn from Warm Paper (globals.css) so blocks look like the rest of
 * TiEEdu; every pair is checked to WCAG AA (4.5:1) in
 * scripts/agentkit-browser.test.ts. The logo orange (#F84109) is never used here.
 *
 * Shape carries meaning as well as colour, for colour-blind learners:
 * hat = When, C-shape = Loop/If, rounded = Think, notch = Tools, shield = Safety.
 */

export type BlockCategory = 'when' | 'goal' | 'think' | 'tools' | 'memory' | 'loop' | 'talk' | 'safety' | 'team' | 'knowledge';
export type BlockShape = 'hat' | 'stack' | 'c' | 'round' | 'shield';

export interface CategoryStyle {
  label: string;
  emoji: string;
  shape: BlockShape;
  light: { fill: string; text: string; edge: string };
  dark: { fill: string; text: string; edge: string };
}

const INK = '#2A1E14';
const PAPER = '#FFF8EE';

export const BLOCK_CATEGORIES: Record<BlockCategory, CategoryStyle> = {
  when: { label: 'When', emoji: '🟡', shape: 'hat', light: { fill: '#FFA41B', text: INK, edge: '#D9800A' }, dark: { fill: '#FFB547', text: INK, edge: '#D9800A' } },
  goal: { label: 'Goal', emoji: '🎯', shape: 'stack', light: { fill: '#8A2346', text: PAPER, edge: '#6A1A36' }, dark: { fill: '#F2A7BE', text: INK, edge: '#C9768F' } },
  think: { label: 'Think', emoji: '💭', shape: 'round', light: { fill: '#2B3FB3', text: PAPER, edge: '#1F2E85' }, dark: { fill: '#A9B5F5', text: INK, edge: '#7C8BE0' } },
  tools: { label: 'Tools', emoji: '🔧', shape: 'stack', light: { fill: '#146C45', text: PAPER, edge: '#0E4F32' }, dark: { fill: '#7FD3A8', text: INK, edge: '#4FAF80' } },
  memory: { label: 'Memory', emoji: '🧠', shape: 'stack', light: { fill: '#9A5B00', text: PAPER, edge: '#6B3E00' }, dark: { fill: '#F2C27A', text: INK, edge: '#C9963F' } },
  loop: { label: 'Loop', emoji: '🔁', shape: 'c', light: { fill: '#0B4F4A', text: PAPER, edge: '#083B37' }, dark: { fill: '#8FD1C9', text: INK, edge: '#5DAFA5' } },
  talk: { label: 'Talk', emoji: '💬', shape: 'stack', light: { fill: '#5B3F9E', text: PAPER, edge: '#432E78' }, dark: { fill: '#C8B6F2', text: INK, edge: '#9F89D6' } },
  safety: { label: 'Safety', emoji: '🛡', shape: 'shield', light: { fill: '#B42318', text: PAPER, edge: '#8A1A12' }, dark: { fill: '#F4A49C', text: INK, edge: '#D0736A' } },
  team: { label: 'Team', emoji: '👥', shape: 'stack', light: { fill: '#1F5F8B', text: PAPER, edge: '#164666' }, dark: { fill: '#9CCBEB', text: INK, edge: '#6AA6CF' } },
  knowledge: { label: 'Knowledge', emoji: '📚', shape: 'stack', light: { fill: '#5C5A1E', text: PAPER, edge: '#424014' }, dark: { fill: '#D9D68F', text: INK, edge: '#B0AC5E' } },
};

/** Motion: one language across the world, timeline and celebrations. */
export const MOTION = {
  /** World step at Normal speed; Slow ×2, Fast ×0.4. */
  stepMs: 600,
  bubbleInMs: 180,
  toolPulseMs: 320,
  celebrateMs: 1400,
  easing: 'cubic-bezier(.2,.8,.2,1)',
  /** With prefers-reduced-motion: no movement, only fades of at most this. */
  reducedFadeMs: 120,
} as const;

export function contrast(a: string, b: string): number {
  const lum = (hex: string) => {
    const n = parseInt(hex.slice(1), 16);
    const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
      const s = c / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
  };
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}
