/**
 * Blockly for the Agent Playground: block shapes, the Warm Paper theme and the
 * per-mission toolbox. Meaning lives in agent-kit's blocks.ts; this file only
 * draws. Browser-only: import it from a component loaded with ssr: false.
 */

import * as Blockly from 'blockly/core';
import * as En from 'blockly/msg/en';
import * as Hi from 'blockly/msg/hi';
import { BLOCK, senseType } from '@/lib/agentkit';
import type { Mission, SandboxDef, Sensor } from '@/lib/agentkit';
import { slotVariants, unlockedTypes } from './toolboxPlan';
import { BLOCK_CATEGORIES, type BlockCategory } from '@/lib/agentkit-ui/palette';
import { BLOCK_TEXT, type Lang } from './i18n';

export interface EditorContext {
  sandbox: SandboxDef;
  mission: Mission;
  lang: Lang;
}

const STYLE: Record<string, BlockCategory> = {
  [BLOCK.whenStart]: 'when',
  [BLOCK.whenEvent]: 'when',
  [BLOCK.whenever]: 'loop',
  [BLOCK.whenAbout]: 'when',
  [BLOCK.never]: 'safety',
  [BLOCK.askBefore]: 'safety',
  [BLOCK.noPii]: 'safety',
  [BLOCK.tool]: 'tools',
  [BLOCK.say]: 'talk',
  [BLOCK.sayWith]: 'talk',
  [BLOCK.ask]: 'talk',
  [BLOCK.if]: 'think',
  [BLOCK.ifElse]: 'think',
  [BLOCK.not]: 'think',
  [BLOCK.logic]: 'think',
  [BLOCK.compare]: 'think',
  [BLOCK.forEach]: 'loop',
  [BLOCK.done]: 'loop',
  [BLOCK.remember]: 'memory',
  [BLOCK.senseBool]: 'knowledge',
  [BLOCK.senseText]: 'knowledge',
  [BLOCK.senseNumber]: 'knowledge',
  [BLOCK.senseList]: 'knowledge',
  [BLOCK.count]: 'knowledge',
  [BLOCK.text]: 'goal',
  [BLOCK.number]: 'goal',
  [BLOCK.bool]: 'goal',
  [BLOCK.rawAction]: 'team',
  [BLOCK.rawValue]: 'team',
};

const CHECK: Record<Sensor['kind'], string> = { boolean: 'Boolean', list: 'Array', text: 'String', number: 'Number' };

function shade(hex: string, amount: number): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (c: number) => Math.max(0, Math.min(255, Math.round(c + (amount < 0 ? c * amount : (255 - c) * amount))));
  const [r, g, b] = [f((n >> 16) & 255), f((n >> 8) & 255), f(n & 255)];
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

export function makeTheme(dark: boolean): Blockly.Theme {
  const blockStyles: Record<string, any> = {};
  const categoryStyles: Record<string, any> = {};
  for (const [id, c] of Object.entries(BLOCK_CATEGORIES)) {
    const t = dark ? c.dark : c.light;
    blockStyles[`${id}_blocks`] = { colourPrimary: t.fill, colourSecondary: shade(t.fill, dark ? -0.15 : 0.35), colourTertiary: t.edge, ...(id === 'when' ? { hat: 'cap' } : {}) };
    categoryStyles[`${id}_category`] = { colour: t.fill };
  }
  return Blockly.Theme.defineTheme(dark ? 'tieedu-dark' : 'tieedu-light', {
    name: dark ? 'tieedu-dark' : 'tieedu-light',
    base: Blockly.Themes.Classic,
    blockStyles,
    categoryStyles,
    componentStyles: dark
      ? { workspaceBackgroundColour: '#1C1611', toolboxBackgroundColour: '#251D17', toolboxForegroundColour: '#F6ECDD', flyoutBackgroundColour: '#2B221B', flyoutForegroundColour: '#F6ECDD', flyoutOpacity: 0.98, scrollbarColour: '#5A4A3C', insertionMarkerColour: '#FFFFFF', insertionMarkerOpacity: 0.3, cursorColour: '#FFB547' }
      : { workspaceBackgroundColour: '#FFF8EE', toolboxBackgroundColour: '#FBF4E8', toolboxForegroundColour: '#2A1E14', flyoutBackgroundColour: '#F5EEE2', flyoutForegroundColour: '#2A1E14', flyoutOpacity: 0.98, scrollbarColour: '#D8CBB5', insertionMarkerColour: '#2A1E14', insertionMarkerOpacity: 0.25, cursorColour: '#D9800A' },
    fontStyle: { family: 'Mukta, "Baloo 2", system-ui, sans-serif', weight: '600', size: 13 },
    startHats: true,
  });
}

/**
 * Blockly paints block text white. Where a palette fill needs ink text (amber
 * When blocks in light mode, every block in dark mode), this CSS repaints only
 * that block's own labels: the child combinator stops at nested blocks.
 */
export function themeCss(): string {
  const rules: string[] = [];
  for (const theme of ['light', 'dark'] as const)
    for (const [id, c] of Object.entries(BLOCK_CATEGORIES)) {
      const fg = c[theme].text;
      const s = `.pg-blockly-${theme} .${id}_blocks`;
      // Blockly 13 names: label fields are g.blocklyLabelField, dropdowns g.blocklyDropdownField.
      rules.push(`${s} > .blocklyLabelField > text, ${s} > .blocklyDropdownField > text { fill: ${fg} !important; }`);
    }
  return rules.join('\n');
}

const toolLabel = (ctx: EditorContext, name: string) => (ctx.lang === 'hi' && ctx.sandbox.toolLabelsHi?.[name]) || ctx.sandbox.tools[name]?.label || name;
const sensorsFor = (ctx: EditorContext): Sensor[] => (ctx.sandbox.sensors || []).filter((s) => !ctx.mission.sensors || ctx.mission.sensors.includes(s.id));

/** Register (or re-register) every block for this mission and language. */
export function defineBlocks(ctx: EditorContext) {
  Blockly.setLocale((ctx.lang === 'hi' ? Hi : En) as any);
  const T = BLOCK_TEXT[ctx.lang];
  const style = (type: string) => `${STYLE[type] || 'think'}_blocks`;
  const json = (type: string, def: Record<string, unknown>) => {
    Blockly.Blocks[type] = {
      init(this: Blockly.Block) {
        this.jsonInit({ ...def, style: style(type) });
      },
    };
  };
  const events = (ctx.sandbox.eventTypes || [{ id: 'message', label: { en: 'a message comes', hi: 'कोई संदेश आए' } }]).map((e) => [e.label[ctx.lang], e.id]);
  const allSensors = ctx.sandbox.sensors || [];
  const guardTools = (Object.keys(ctx.sandbox.tools).length ? Object.keys(ctx.sandbox.tools) : ['']).map((t) => [t ? toolLabel(ctx, t) : '—', t]);

  json(BLOCK.whenStart, { message0: T.whenStart, message1: '%1', args1: [{ type: 'input_statement', name: 'DO' }], tooltip: 'Runs once when the day starts.' });
  json(BLOCK.whenEvent, { message0: `${T.when} %1`, args0: [{ type: 'field_dropdown', name: 'EVENT', options: events }], message1: '%1', args1: [{ type: 'input_statement', name: 'DO' }], tooltip: 'Runs every time this happens.' });
  const intents = [...(ctx.sandbox.intents || []).map((i) => [i.label?.[ctx.lang] || i.id.replace(/_/g, ' '), i.id]), [T.somethingElse, 'none']];
  json(BLOCK.whenAbout, { message0: `${T.whenAbout} %1`, args0: [{ type: 'field_dropdown', name: 'INTENT', options: intents }], message1: '%1', args1: [{ type: 'input_statement', name: 'DO' }], tooltip: 'Runs when a message is about this. The robot works out what each message wants.' });
  json(BLOCK.whenever, { message0: T.whenever, args0: [{ type: 'input_value', name: 'COND', check: 'Boolean' }], message1: '%1', args1: [{ type: 'input_statement', name: 'DO' }], tooltip: 'Checks again and again until the mission goal is met.' });
  json(BLOCK.never, { message0: T.never, args0: [{ type: 'field_dropdown', name: 'TOOL', options: guardTools }], message1: T.neverWhen, args1: [{ type: 'input_value', name: 'COND', check: 'Boolean' }], message2: T.because, args2: [{ type: 'field_input', name: 'REASON', text: '' }], inputsInline: false, tooltip: 'A safety shield: Tiko will never do this, whatever the other blocks say.' });
  json(BLOCK.askBefore, { message0: T.askBefore, args0: [{ type: 'field_dropdown', name: 'TOOL', options: guardTools }], tooltip: 'Tiko stops and asks you first.' });
  json(BLOCK.noPii, { message0: T.noPii, tooltip: 'Tiko never says or sends phone numbers, emails or ID numbers.' });
  json(BLOCK.say, { message0: T.say, args0: [{ type: 'field_input', name: 'TEXT', text: 'Hello!' }], previousStatement: null, nextStatement: null });
  json(BLOCK.sayWith, { message0: T.sayWith, args0: [{ type: 'field_input', name: 'BEFORE', text: 'Welcome, ' }, { type: 'input_value', name: 'VALUE', check: ['String', 'Number'] }, { type: 'field_input', name: 'AFTER', text: '!' }], inputsInline: true, previousStatement: null, nextStatement: null });
  json(BLOCK.ask, { message0: T.ask, args0: [{ type: 'field_input', name: 'TEXT', text: 'May I?' }], previousStatement: null, nextStatement: null, tooltip: 'Tiko waits for a grown-up to answer.' });
  json(BLOCK.if, { message0: T.if, args0: [{ type: 'input_value', name: 'COND', check: 'Boolean' }], message1: `${T.then} %1`, args1: [{ type: 'input_statement', name: 'THEN' }], previousStatement: null, nextStatement: null });
  json(BLOCK.ifElse, { message0: T.if, args0: [{ type: 'input_value', name: 'COND', check: 'Boolean' }], message1: `${T.then} %1`, args1: [{ type: 'input_statement', name: 'THEN' }], message2: `${T.else} %1`, args2: [{ type: 'input_statement', name: 'ELSE' }], previousStatement: null, nextStatement: null });
  json(BLOCK.forEach, { message0: T.forEach, args0: [{ type: 'input_value', name: 'LIST', check: 'Array' }], message1: T.that, args1: [{ type: 'input_value', name: 'WHERE', check: 'Boolean' }], message2: `${T.do} %1`, args2: [{ type: 'input_statement', name: 'DO' }], previousStatement: null, nextStatement: null });
  json(BLOCK.done, { message0: T.done, previousStatement: null });
  json(BLOCK.remember, { message0: T.remember, args0: [{ type: 'field_input', name: 'KEY', text: 'note' }, { type: 'input_value', name: 'VALUE' }], inputsInline: true, previousStatement: null, nextStatement: null });
  json(BLOCK.not, { message0: T.not, args0: [{ type: 'input_value', name: 'A', check: 'Boolean' }], output: 'Boolean' });
  json(BLOCK.logic, { message0: '%1 %2 %3', args0: [{ type: 'input_value', name: 'A', check: 'Boolean' }, { type: 'field_dropdown', name: 'OP', options: [[T.and, 'and'], [T.or, 'or']] }, { type: 'input_value', name: 'B', check: 'Boolean' }], inputsInline: true, output: 'Boolean' });
  json(BLOCK.compare, { message0: '%1 %2 %3', args0: [{ type: 'input_value', name: 'A' }, { type: 'field_dropdown', name: 'OP', options: [['=', 'eq'], ['≠', 'neq'], ['>', 'gt'], ['<', 'lt'], ['≥', 'gte'], ['≤', 'lte']] }, { type: 'input_value', name: 'B' }], inputsInline: true, output: 'Boolean' });
  json(BLOCK.count, { message0: T.count, args0: [{ type: 'input_value', name: 'LIST', check: 'Array' }], output: 'Number' });
  json(BLOCK.text, { message0: '“%1”', args0: [{ type: 'field_input', name: 'TEXT', text: '' }], output: 'String' });
  json(BLOCK.number, { message0: '%1', args0: [{ type: 'field_number', name: 'NUM', value: 0 }], output: 'Number' });
  json(BLOCK.bool, { message0: '%1', args0: [{ type: 'field_dropdown', name: 'BOOL', options: [[T.yes, 'TRUE'], [T.no, 'FALSE']] }], output: 'Boolean' });
  json(BLOCK.rawAction, { message0: T.advancedStep, args0: [{ type: 'field_label_serializable', name: 'JSON', text: '{}' }], previousStatement: null, nextStatement: null, tooltip: 'Made in Flow or Code. It runs as written.' });
  json(BLOCK.rawValue, { message0: T.advancedValue, args0: [{ type: 'field_label_serializable', name: 'JSON', text: 'null' }], output: null, tooltip: 'Made in Flow or Code. It runs as written.' });

  // Sensing: one block type per kind (yes/no, words, number, list), so a block
  // has its final shape before it is connected while blocks load. The dropdown
  // offers the sensors of that kind.
  for (const kind of ['boolean', 'text', 'number', 'list'] as const) {
    const ofKind = allSensors.filter((s) => s.kind === kind);
    const opts = (ofKind.length ? ofKind : [{ id: '', label: { en: '—', hi: '—' } } as Sensor]).map((s) => [s.label[ctx.lang], s.id]);
    json(senseType(kind), { message0: '%1', args0: [{ type: 'field_dropdown', name: 'SENSOR', options: opts }], output: CHECK[kind] });
  }

  // Tools: the tool's name is extra state; its inputs are built from the tool's params.
  Blockly.Blocks[BLOCK.tool] = {
    tool_: '',
    valueParams_: [] as string[],
    init(this: Blockly.Block & { tool_: string }) {
      this.setPreviousStatement(true);
      this.setNextStatement(true);
      this.setStyle(style(BLOCK.tool));
    },
    saveExtraState(this: Blockly.Block & { tool_: string; valueParams_: string[] }) {
      return { tool: this.tool_, ...(this.valueParams_.length ? { valueParams: this.valueParams_ } : {}) };
    },
    loadExtraState(this: Blockly.Block & { tool_: string; valueParams_: string[] }, state: { tool?: string; valueParams?: string[] }) {
      this.tool_ = String(state?.tool || '');
      this.valueParams_ = Array.isArray(state?.valueParams) ? state.valueParams.map(String) : [];
      const def = ctx.sandbox.tools[this.tool_];
      if (!def) {
        this.appendDummyInput().appendField(`? ${this.tool_}`);
        return;
      }
      this.setTooltip(def.description);
      const params = Object.entries(def.params);
      const head = this.appendDummyInput('HEAD').appendField(toolLabel(ctx, this.tool_));
      for (const [p, pd] of params) {
        if (pd.enum && !this.valueParams_.includes(p)) {
          const opts = pd.enum.map((e) => [pd.labels?.[e]?.[ctx.lang] || e.replace(/_/g, ' '), e]);
          head.appendField(new Blockly.FieldDropdown(opts as any), `P_${p}`);
        } else this.appendValueInput(`P_${p}`).setCheck(['String', 'Number']);
      }
      this.setInputsInline(true);
    },
  };
}

// ---------------------------------------------------------------------------
// Toolbox
// ---------------------------------------------------------------------------

export function buildToolbox(ctx: EditorContext) {
  const T = BLOCK_TEXT[ctx.lang];
  const open = unlockedTypes(ctx.mission, ctx.sandbox);
  const variants = slotVariants(ctx.mission, ctx.sandbox);
  const sensors = sensorsFor(ctx);
  const text = (t = '') => ({ shadow: { type: BLOCK.text, fields: { TEXT: t } } });
  const b = (type: string, extra: Record<string, unknown> = {}) => (open.has(type) ? [{ kind: 'block', type, ...extra }] : []);
  const visitor = sensors.find((s) => s.kind === 'text' && !s.insideList);
  const cats = [
    { name: T.cats.when, cat: 'when', contents: [...b(BLOCK.whenStart), ...b(BLOCK.whenEvent), ...b(BLOCK.whenAbout)] },
    {
      name: T.cats.tools,
      cat: 'tools',
      contents: ctx.mission.tools.map((tool) => {
        const def = ctx.sandbox.tools[tool];
        const inputs: Record<string, unknown> = {};
        for (const [p, pd] of Object.entries(def?.params || {})) if (!pd.enum) inputs[`P_${p}`] = text();
        return { kind: 'block', type: BLOCK.tool, extraState: { tool }, ...(Object.keys(inputs).length ? { inputs } : {}) };
      }).concat(variants.map((v) => ({ kind: 'block', type: BLOCK.tool, extraState: { tool: v.tool, valueParams: v.valueParams } } as any))),
    },
    {
      name: T.cats.talk,
      cat: 'talk',
      contents: [...b(BLOCK.say), ...b(BLOCK.sayWith, visitor ? { inputs: { VALUE: { block: { type: senseType(visitor.kind), fields: { SENSOR: visitor.id } } } } } : { inputs: { VALUE: text('') } }), ...b(BLOCK.ask)],
    },
    { name: T.cats.think, cat: 'think', contents: [...b(BLOCK.if), ...b(BLOCK.ifElse), ...b(BLOCK.not), ...b(BLOCK.logic), ...b(BLOCK.compare, { inputs: { B: { shadow: { type: BLOCK.number, fields: { NUM: 0 } } } } })] },
    { name: T.cats.loop, cat: 'loop', contents: [...b(BLOCK.forEach), ...b(BLOCK.whenever), ...b(BLOCK.done)] },
    {
      name: T.cats.sensing,
      cat: 'knowledge',
      contents: [...sensors.map((s) => ({ kind: 'block', type: senseType(s.kind), fields: { SENSOR: s.id } })), ...b(BLOCK.count)],
    },
    { name: T.cats.safety, cat: 'safety', contents: [...b(BLOCK.never), ...b(BLOCK.askBefore), ...b(BLOCK.noPii)] },
    { name: T.cats.values, cat: 'goal', contents: open.has(BLOCK.compare) || open.has(BLOCK.text) ? [{ kind: 'block', type: BLOCK.text }, { kind: 'block', type: BLOCK.number }] : [] },
  ];
  return {
    kind: 'categoryToolbox',
    contents: cats.filter((c) => c.contents.length).map((c) => ({ kind: 'category', name: c.name, categorystyle: `${c.cat}_category`, contents: c.contents })),
  };
}
