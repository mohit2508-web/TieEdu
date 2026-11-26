import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Background, Controls, Handle, Position, ReactFlow, ReactFlowProvider, applyNodeChanges, useReactFlow, type Edge, type Node, type NodeChange, type NodeProps } from '@xyflow/react';
import type { AgentSpec, Lab } from '@/lib/agentkit';
import { BLOCK_CATEGORIES } from '@/lib/agentkit-ui/palette';

/**
 * The Flow view (plan §5.1): the agent as boxes and arrows. Drag a tool from
 * the shelf onto the canvas to give it to the agent; select a tool and press
 * Delete to take it away. Positions are saved in spec.layout.flow. The tool
 * the agent is using right now glows. Loaded with ssr: false.
 */

type Pos = Record<string, { x: number; y: number }>;
type Data = { title: string; lines: string[]; tone: keyof typeof BLOCK_CATEGORIES; active?: boolean; badge?: string; onOpen?: () => void };

function Box({ data, selected }: NodeProps<Node<Data>>) {
  const c = BLOCK_CATEGORIES[data.tone].light;
  return (
    <div
      className="w-[220px] rounded-2xl border-2 bg-card shadow-sm transition"
      style={{ borderColor: data.active ? '#FFA41B' : selected ? c.fill : 'rgb(var(--rgb-border-subtle))', boxShadow: data.active ? '0 0 0 6px rgba(255,164,27,.35)' : undefined }}
      onDoubleClick={data.onOpen}
    >
      <Handle type="target" position={Position.Left} className="!h-2.5 !w-2.5 !border-0" style={{ background: c.fill }} />
      <div className="flex items-center justify-between gap-2 rounded-t-[14px] px-3 py-1.5 text-xs font-bold" style={{ background: c.fill, color: c.text }}>
        <span className="truncate">{data.title}</span>
        {data.badge && <span className="shrink-0 rounded-full bg-white/80 px-1.5 text-[11px] text-[#2A1E14]">{data.badge}</span>}
      </div>
      <div className="flex flex-col gap-0.5 px-3 py-2 text-xs text-body">
        {data.lines.map((l, i) => (
          <span key={i} className="line-clamp-3 break-words">
            {l}
          </span>
        ))}
      </div>
      <Handle type="source" position={Position.Right} className="!h-2.5 !w-2.5 !border-0" style={{ background: c.fill }} />
    </div>
  );
}

const nodeTypes = { box: Box };
const DEFAULT: Pos = { trigger: { x: 0, y: 160 }, brain: { x: 280, y: 140 }, safety: { x: 280, y: 330 }, answer: { x: 900, y: 160 } };

export interface FlowCanvasProps {
  lab: Lab;
  spec: AgentSpec;
  onChange: (spec: AgentSpec) => void;
  activeTool: string | null;
  onOpenAgent: () => void;
}

function Canvas({ lab, spec, onChange, activeTool, onOpenAgent }: FlowCanvasProps) {
  const rf = useReactFlow();
  const wrap = useRef<HTMLDivElement>(null);
  const saved = useMemo(() => ((spec.layout?.flow as any)?.positions || {}) as Pos, [spec.layout]);
  const pos = (id: string, i = 0): { x: number; y: number } => saved[id] || DEFAULT[id] || { x: 600, y: 20 + i * 130 };
  const never = new Set(spec.guardrails.filter((g) => g.kind === 'never').map((g: any) => g.tool));

  const derived: Node<Data>[] = useMemo(() => {
    const safety = spec.guardrails.map((g) => (g.kind === 'no_pii' ? 'No personal details' : g.kind === 'max_cost' ? `Stop above $${g.usd}` : g.kind === 'never' ? `Never ${g.tool}` : `Ask before ${g.tool}`));
    return [
      { id: 'trigger', type: 'box', deletable: false, position: pos('trigger'), data: { title: 'When', tone: 'when', lines: ['a question comes'] } },
      { id: 'brain', type: 'box', deletable: false, position: pos('brain'), data: { title: 'Brain', tone: 'think', badge: (spec.brain.model || '').replace('claude-', ''), lines: [spec.goal || 'No goal yet', (spec.instructions || 'No instructions yet').slice(0, 140)], onOpen: onOpenAgent } },
      { id: 'safety', type: 'box', deletable: false, position: pos('safety'), data: { title: 'Safety', tone: 'safety', lines: safety.length ? safety : ['No safety rules yet'], onOpen: onOpenAgent } },
      ...spec.tools.map((t, i) => ({ id: `tool:${t}`, type: 'box', position: pos(`tool:${t}`, i), data: { title: t, tone: 'tools' as const, active: activeTool === t, badge: never.has(t) ? '🛡 never' : undefined, lines: [lab.sandbox.tools[t]?.description || spec.customTools?.find((c) => c.name === t)?.description || ''] } })),
      { id: 'answer', type: 'box', deletable: false, position: pos('answer'), data: { title: 'Answer', tone: 'talk', lines: ['to the person who asked'] } },
    ];
  }, [spec, lab, activeTool, onOpenAgent]); // eslint-disable-line react-hooks/exhaustive-deps

  const edges: Edge[] = useMemo(
    () => [
      { id: 'e-t-b', source: 'trigger', target: 'brain' },
      { id: 'e-b-a', source: 'brain', target: 'answer' },
      ...spec.tools.map((t) => ({ id: `e-b-${t}`, source: 'brain', target: `tool:${t}`, animated: activeTool === t, style: activeTool === t ? { stroke: '#FFA41B', strokeWidth: 3 } : undefined })),
    ],
    [spec.tools, activeTool],
  );

  // React Flow needs its own copy of the nodes: it measures them and tracks
  // selection. Merge each new picture of the spec into that copy.
  const [nodes, setNodes] = useState<Node<Data>[]>([]);
  useEffect(() => {
    setNodes((prev) => derived.map((n) => {
      const old = prev.find((o) => o.id === n.id);
      return old ? { ...n, measured: old.measured, selected: old.selected, dragging: old.dragging } : n;
    }));
  }, [derived]);

  const savePositions = useCallback(
    (moved: Pos) => onChange({ ...spec, layout: { ...(spec.layout || {}), flow: { ...((spec.layout?.flow as object) || {}), positions: { ...saved, ...moved } } } }),
    [spec, saved, onChange],
  );

  const onNodesChange = useCallback(
    (changes: NodeChange[]) => {
      setNodes((nds) => applyNodeChanges(changes, nds) as Node<Data>[]);
      const moved: Pos = {};
      const removed: string[] = [];
      for (const c of changes) {
        // Save a position when a drag ends, not on every frame of it.
        if (c.type === 'position' && c.position && c.dragging === false) moved[c.id] = { x: Math.round(c.position.x), y: Math.round(c.position.y) };
        if (c.type === 'remove' && c.id.startsWith('tool:')) removed.push(c.id.slice(5));
      }
      if (removed.length) onChange({ ...spec, tools: spec.tools.filter((t) => !removed.includes(t)) });
      else if (Object.keys(moved).length) savePositions(moved);
    },
    [spec, onChange, savePositions],
  );

  const shelf = [...lab.tools, ...(spec.customTools || []).map((c) => c.name)].filter((t) => !spec.tools.includes(t));
  const known = (t: string) => lab.tools.includes(t) || !!spec.customTools?.some((c) => c.name === t);
  const addTool = (t: string, at?: { x: number; y: number }) =>
    onChange({ ...spec, tools: [...spec.tools, t], layout: { ...(spec.layout || {}), flow: { ...((spec.layout?.flow as object) || {}), positions: { ...saved, ...(at ? { [`tool:${t}`]: at } : {}) } } } });

  return (
    <div className="flex h-full min-h-[420px] flex-col">
      <div className="flex flex-wrap items-center gap-2 border-b border-line bg-card px-3 py-2 text-sm">
        <span className="font-bold text-heading">Tool shelf</span>
        {shelf.length === 0 && <span className="text-muted">Every tool is in use.</span>}
        {shelf.map((t) => (
          <button
            key={t}
            type="button"
            draggable
            onDragStart={(e) => e.dataTransfer.setData('application/x-tieedu-tool', t)}
            onClick={() => addTool(t)}
            title="Drag onto the canvas, or click to add"
            className="cursor-grab rounded-full border border-line bg-paper px-3 py-1 font-mono text-xs font-semibold text-heading hover:bg-surface-hover"
          >
            + {t}
          </button>
        ))}
        <span className="ml-auto text-xs text-muted">Select a tool and press Delete to remove it · double-click Brain or Safety to edit</span>
      </div>
      <div
        ref={wrap}
        className="min-h-0 flex-1"
        onDragOver={(e) => {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'move';
        }}
        onDrop={(e) => {
          const t = e.dataTransfer.getData('application/x-tieedu-tool');
          if (!t || spec.tools.includes(t) || !known(t)) return;
          e.preventDefault();
          const p = rf.screenToFlowPosition({ x: e.clientX, y: e.clientY });
          addTool(t, { x: Math.round(p.x), y: Math.round(p.y) });
        }}
      >
        <ReactFlow nodes={nodes} edges={edges} nodeTypes={nodeTypes} onNodesChange={onNodesChange} onNodeDragStop={(_e, n) => savePositions({ [n.id]: { x: Math.round(n.position.x), y: Math.round(n.position.y) } })} fitView fitViewOptions={{ padding: 0.2 }} deleteKeyCode={['Backspace', 'Delete']} proOptions={{ hideAttribution: true }} nodesConnectable={false}>
          <Background gap={24} />
          <Controls showInteractive={false} />
        </ReactFlow>
      </div>
    </div>
  );
}

export default function FlowCanvas(props: FlowCanvasProps) {
  return (
    <ReactFlowProvider>
      <Canvas {...props} />
    </ReactFlowProvider>
  );
}
