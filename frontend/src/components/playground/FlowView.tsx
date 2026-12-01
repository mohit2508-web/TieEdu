import React, { useMemo } from 'react';
import { Background, Controls, Handle, MarkerType, Position, ReactFlow, ReactFlowProvider, type Edge, type Node, type NodeProps } from '@xyflow/react';
import { FLOW_LAYOUT, specToFlow, type AgentSpec, type FlowKind, type SandboxDef } from '@/lib/agentkit';
import { BLOCK_CATEGORIES } from '@/lib/agentkit-ui/palette';

/**
 * The Flow view (Maker band): the agent built in Blocks, drawn as a
 * flowchart. Read-only in this version. The running step glows; clicking a
 * box opens its block. Loaded with ssr: false.
 */

const TONE: Record<FlowKind, keyof typeof BLOCK_CATEGORIES> = { when: 'when', tool: 'tools', say: 'talk', ask: 'talk', if: 'think', loop: 'loop', memory: 'memory', handoff: 'team', stop: 'safety', safety: 'safety' };
const ICON: Record<FlowKind, string> = { when: '⚡', tool: '🔧', say: '💬', ask: '🙋', if: '❓', loop: '🔁', memory: '🧠', handoff: '👉', stop: '⏹', safety: '🛡' };
type Data = { label: string; kind: FlowKind; active: boolean; clickable: boolean };

function Box({ data }: NodeProps<Node<Data>>) {
  const c = BLOCK_CATEGORIES[TONE[data.kind]].light;
  return (
    <div
      className="flex items-start gap-2 rounded-2xl border-2 px-3 py-2 text-[13px] leading-snug shadow-sm transition"
      style={{
        width: FLOW_LAYOUT.w,
        minHeight: FLOW_LAYOUT.h - 8,
        background: data.kind === 'if' ? '#EEF1FF' : '#FFFFFF',
        borderColor: data.active ? '#FFA41B' : c.fill,
        borderStyle: data.kind === 'if' ? 'dashed' : 'solid',
        boxShadow: data.active ? '0 0 0 6px rgba(255,164,27,.4)' : undefined,
        cursor: data.clickable ? 'pointer' : 'default',
      }}
      data-kind={data.kind}
      data-active={data.active ? 'true' : undefined}
    >
      <Handle type="target" position={Position.Top} className="!h-2 !w-2 !border-0" style={{ background: c.fill }} />
      <span className="grid h-6 w-6 shrink-0 place-items-center rounded-lg text-[13px]" style={{ background: c.fill }} aria-hidden>
        {ICON[data.kind]}
      </span>
      <span className="line-clamp-3 min-w-0 break-words font-semibold text-[#2A1E14]">{data.label}</span>
      <Handle type="source" position={Position.Bottom} className="!h-2 !w-2 !border-0" style={{ background: c.fill }} />
    </div>
  );
}
const nodeTypes = { box: Box };
const EDGE_COLOR: Record<string, string> = { yes: '#146C45', no: '#B42318', each: '#0B4F4A', done: '#6B5B4B' };

export default function FlowView({ spec, sandbox, active, onPick, lang }: { spec: AgentSpec; sandbox: SandboxDef; active: string | null; onPick: (src: string) => void; lang: 'en' | 'hi' }) {
  const flow = useMemo(() => specToFlow(spec, sandbox), [spec, sandbox]);
  const safety = flow.nodes.find((n) => n.kind === 'safety')?.label || '';
  const nodes: Node<Data>[] = useMemo(
    // safety rules show as a strip above the chart, not as a box far away
    () => flow.nodes.filter((n) => n.kind !== 'safety').map((n) => ({ id: n.id, type: 'box', position: { x: n.x, y: n.y }, draggable: false, connectable: false, data: { label: n.label, kind: n.kind, active: !!n.src && n.src === active, clickable: !!n.src } })),
    [flow, active],
  );
  const words = lang === 'hi' ? { yes: 'हाँ', no: 'नहीं', each: 'हर एक', done: 'हो गया' } : { yes: 'yes', no: 'no', each: 'each', done: 'done' };
  const edges: Edge[] = useMemo(
    () =>
      flow.edges.map((e) => ({
        id: e.id,
        source: e.from,
        target: e.to,
        type: e.back ? 'smoothstep' : 'default',
        label: e.label ? words[e.label] : undefined,
        labelStyle: { fontWeight: 800, fill: EDGE_COLOR[e.label || ''] || '#6B5B4B' },
        labelBgStyle: { fill: '#FFF8EE' },
        style: { stroke: EDGE_COLOR[e.label || ''] || '#B8A58C', strokeWidth: 2, strokeDasharray: e.back ? '6 4' : undefined },
        markerEnd: { type: MarkerType.ArrowClosed, color: EDGE_COLOR[e.label || ''] || '#B8A58C' },
      })),
    [flow, words.yes], // eslint-disable-line react-hooks/exhaustive-deps
  );
  if (!flow.nodes.some((n) => n.kind !== 'safety'))
    return (
      <div className="grid h-full place-items-center p-6 text-center text-[15px] text-[#6B5B4B]" data-testid="flow-empty">
        {lang === 'hi' ? 'अभी कोई ब्लॉक नहीं। Blocks में एजेंट बनाओ, यहाँ उसका फ़्लोचार्ट दिखेगा।' : 'No blocks yet. Build your agent in Blocks and its flowchart appears here.'}
      </div>
    );
  return (
    <div className="flex h-full w-full flex-col bg-[#FFF8EE]" data-testid="flow-view">
      {safety && (
        <p className="flex items-start gap-2 border-b border-[#EADFCC] bg-[#FFF1EE] px-3 py-1.5 text-[13px] font-semibold text-[#8A1A12]" data-testid="flow-safety">
          <span aria-hidden>🛡</span> {safety.replace(/^Safety: /, lang === 'hi' ? 'सुरक्षा: ' : 'Safety: ')}
        </p>
      )}
      <div className="min-h-0 flex-1">
      <ReactFlowProvider>
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          fitView
          // readable text first: never shrink below 0.6 to fit; scroll or zoom for big agents
          fitViewOptions={{ padding: 0.12, minZoom: 0.6, maxZoom: 1 }}
          minZoom={0.2}
          nodesDraggable={false}
          nodesConnectable={false}
          elementsSelectable={false}
          onNodeClick={(_e, n) => {
            const src = flow.nodes.find((x) => x.id === n.id)?.src;
            if (src) onPick(src);
          }}
          proOptions={{ hideAttribution: true }}
        >
          <Background gap={20} color="#EADFCC" />
          <Controls showInteractive={false} />
        </ReactFlow>
      </ReactFlowProvider>
      </div>
    </div>
  );
}
