import React, { useEffect, useRef } from 'react';
import * as Blockly from 'blockly/core';
import type { BWorkspace, Mission, SandboxDef } from '@/lib/agentkit';
import { buildToolbox, defineBlocks, makeTheme, themeCss } from '@/lib/playground/blocklySetup';
import type { Lang } from '@/lib/playground/i18n';

/**
 * The Blocks view. Loaded with next/dynamic (ssr: false) because Blockly
 * needs the DOM. The workspace is re-created when the mission, language or
 * theme changes; the blocks themselves are carried across as JSON.
 */
export interface BlocksEditorProps {
  sandbox: SandboxDef;
  mission: Mission;
  lang: Lang;
  dark: boolean;
  /** Blocks to show. A new `nonce` forces a reload (Show me, Start over, shared link). */
  load: { ws: BWorkspace | null; nonce: number };
  onChange: (ws: BWorkspace) => void;
  /** The block that is running now (from the trace), lit up while the agent runs. */
  lit?: string | null;
  /** A block to select and scroll to (from the Flow view); a new `nonce` repeats it. */
  focus?: { id: string; nonce: number } | null;
}

let cssInjected = false;

/** Put the top-left of the blocks just inside the view, clear of the toolbox. */
function showTopLeft(w: Blockly.WorkspaceSvg) {
  if (!w.getTopBlocks(false).length) return;
  // Answers, starters and shared agents arrive with rough positions. Tidy only
  // when top blocks overlap, so a child's own arrangement is left alone.
  const boxes = w.getTopBlocks(false).map((b) => b.getBoundingRectangle());
  const overlap = boxes.some((a, i) => boxes.some((b, j) => j > i && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom));
  if (overlap) w.cleanUp();
  const box = w.getBlocksBoundingBox();
  const s = w.scale;
  w.scroll(24 - box.left * s, 24 - box.top * s);
}

export default function BlocksEditor({ sandbox, mission, lang, dark, load, onChange, lit = null, focus = null }: BlocksEditorProps) {
  const host = useRef<HTMLDivElement>(null);
  const ws = useRef<Blockly.WorkspaceSvg | null>(null);
  const latest = useRef<BWorkspace | null>(load.ws);
  const change = useRef(onChange);
  change.current = onChange;

  useEffect(() => {
    latest.current = load.ws;
  }, [load]);

  useEffect(() => {
    if (!host.current) return;
    if (!cssInjected) {
      const el = document.createElement('style');
      el.id = 'pg-blockly-theme';
      el.textContent = themeCss();
      document.head.appendChild(el);
      cssInjected = true;
    }
    defineBlocks({ sandbox, mission, lang });
    const w = Blockly.inject(host.current, {
      renderer: 'zelos',
      // Served from our own origin (public/blockly-media, copied from blockly@13.4.0/media).
      media: '/blockly-media/',
      theme: makeTheme(dark),
      toolbox: buildToolbox({ sandbox, mission, lang }) as any,
      trashcan: true,
      sounds: false,
      zoom: { controls: true, wheel: false, startScale: 0.85, maxScale: 1.6, minScale: 0.5, pinch: true },
      move: { scrollbars: true, drag: true, wheel: true },
      grid: { spacing: 28, length: 2, colour: dark ? '#3A3028' : '#E8DFD0', snap: true },
    });
    ws.current = w;
    try {
      if (latest.current) Blockly.serialization.workspaces.load(latest.current as any, w);
    } catch {
      w.clear();
    }
    showTopLeft(w);
    const listener = (e: Blockly.Events.Abstract) => {
      if (e.isUiEvent) return;
      const json = Blockly.serialization.workspaces.save(w) as unknown as BWorkspace;
      latest.current = json;
      change.current(json);
    };
    w.addChangeListener(listener);
    const ro = new ResizeObserver(() => Blockly.svgResize(w));
    ro.observe(host.current);
    return () => {
      ro.disconnect();
      w.removeChangeListener(listener);
      w.dispose();
      ws.current = null;
    };
  }, [sandbox, mission, lang, dark]);

  // Reload blocks on request without rebuilding the workspace.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const w = ws.current;
    if (!w) return;
    Blockly.Events.disable();
    try {
      w.clear();
      if (load.ws) Blockly.serialization.workspaces.load(load.ws as any, w);
    } catch {
      // A block that will not load must not take the editor down with it.
      w.clear();
    } finally {
      Blockly.Events.enable();
    }
    const json = Blockly.serialization.workspaces.save(w) as unknown as BWorkspace;
    latest.current = json;
    change.current(json);
    showTopLeft(w);
  }, [load.nonce]); // eslint-disable-line react-hooks/exhaustive-deps

  // Light up the running block (Blockly's own highlight; cleared when nothing runs).
  useEffect(() => {
    const w = ws.current;
    if (!w) return;
    try {
      w.highlightBlock(lit && w.getBlockById(lit) ? lit : null);
    } catch {
      /* a block removed mid-run: nothing to light */
    }
    host.current?.setAttribute('data-lit', lit || '');
  }, [lit]);

  // Jump to a block picked in the Flow view.
  useEffect(() => {
    const w = ws.current;
    if (!w || !focus) return;
    try {
      // the editor may have been hidden while the Flow view was open
      Blockly.svgResize(w);
      const b = w.getBlockById(focus.id);
      if (b) {
        b.select();
        w.centerOnBlock(focus.id);
      }
    } catch {
      /* the block is gone: nothing to show */
    }
    host.current?.setAttribute('data-focus', focus.id);
  }, [focus]);

  return <div ref={host} className={`pg-blockly ${dark ? 'pg-blockly-dark' : 'pg-blockly-light'}`} />;
}
