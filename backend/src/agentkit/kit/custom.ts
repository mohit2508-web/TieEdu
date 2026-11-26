// GENERATED from shared/agent-kit/src by scripts/sync-agent-kit.mjs. Do not edit here.
/**
 * Custom HTTP tools (plan §5.2 TOOL): a learner describes an API call (method,
 * URL with {path} params, query and JSON body params) and the agent can use
 * it like any built-in tool. Also: import tools from an OpenAPI 3 document.
 *
 * The kit never calls the network itself. The host passes an `HttpClient`
 * (the browser's fetch in Studio). Every tool is checked first: https only,
 * no localhost / private / link-local hosts, no IP literals, limited sizes.
 */

import type { ParamDef, ToolDef, ToolResult } from './sandbox';

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'DELETE';
export type ParamIn = 'path' | 'query' | 'body';

export interface CustomParam extends ParamDef {
  in: ParamIn;
}

export interface CustomTool {
  name: string;
  description: string;
  method: HttpMethod;
  /** https URL; `{name}` marks a path parameter. */
  url: string;
  params: Record<string, CustomParam>;
}

export interface HttpRequest {
  method: HttpMethod;
  url: string;
  body?: string;
}
export interface HttpResponse {
  status: number;
  body: string;
}
export type HttpClient = (req: HttpRequest) => Promise<HttpResponse>;

export const CUSTOM_LIMITS = { tools: 12, params: 10, url: 500, description: 500, response: 6000 } as const;
const NAME = /^[a-z][a-z0-9_]{1,40}$/;
const RESERVED = ['say', 'ask_human', 'remember', 'done', 'handoff'];

/** Hosts an agent may not call from a learner's browser or our servers. */
export function isBlockedHost(host: string): boolean {
  const h = host.toLowerCase().replace(/^\[|\]$/g, '');
  if (!h || h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h.endsWith('.internal')) return true;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(h)) return true; // IPv4 literal
  if (h.includes(':')) return true; // IPv6 literal
  return false;
}

export function checkCustomTool(t: unknown, taken: string[] = []): string[] {
  const e: string[] = [];
  const x = t as Partial<CustomTool> | null;
  if (!x || typeof x !== 'object') return ['A custom tool must be an object.'];
  const label = typeof x.name === 'string' && x.name ? `"${x.name}"` : 'A custom tool';
  if (typeof x.name !== 'string' || !NAME.test(x.name)) e.push(`${label}: use a name like get_weather (small letters, digits, _).`);
  else if (RESERVED.includes(x.name) || taken.includes(x.name)) e.push(`${label}: that name is already used.`);
  if (typeof x.description !== 'string' || !x.description.trim()) e.push(`${label}: describe what it does, so the model knows when to use it.`);
  else if (x.description.length > CUSTOM_LIMITS.description) e.push(`${label}: the description is too long.`);
  if (!['GET', 'POST', 'PUT', 'DELETE'].includes(String(x.method))) e.push(`${label}: method must be GET, POST, PUT or DELETE.`);
  let url: URL | null = null;
  try {
    url = typeof x.url === 'string' && x.url.length <= CUSTOM_LIMITS.url ? new URL(x.url.replace(/\{(\w+)\}/g, 'p')) : null;
  } catch {
    url = null;
  }
  if (!url) e.push(`${label}: the URL is not valid.`);
  else if (url.protocol !== 'https:') e.push(`${label}: the URL must start with https://`);
  else if (isBlockedHost(url.hostname)) e.push(`${label}: that host is not allowed (local, private or a bare IP address).`);
  else if (url.username || url.password) e.push(`${label}: do not put a username or password in the URL.`);
  const params = x.params && typeof x.params === 'object' ? x.params : {};
  const names = Object.keys(params);
  if (names.length > CUSTOM_LIMITS.params) e.push(`${label}: at most ${CUSTOM_LIMITS.params} parameters.`);
  for (const n of names) {
    const p = (params as any)[n];
    if (!/^[a-zA-Z_][a-zA-Z0-9_]{0,40}$/.test(n)) e.push(`${label}: parameter "${n}" needs a simple name.`);
    if (!p || !['string', 'number', 'boolean', 'object', 'array'].includes(p.type)) e.push(`${label}: parameter "${n}" needs a type.`);
    if (!p || !['path', 'query', 'body'].includes(p.in)) e.push(`${label}: parameter "${n}" must go in the path, the query or the body.`);
    if (p?.in === 'body' && x.method === 'GET') e.push(`${label}: a GET request has no body; send "${n}" in the query.`);
  }
  for (const m of String(x.url || '').matchAll(/\{(\w+)\}/g)) if ((params as any)[m[1]]?.in !== 'path') e.push(`${label}: {${m[1]}} in the URL needs a path parameter of that name.`);
  return e;
}

export function buildRequest(t: CustomTool, args: Record<string, unknown>): HttpRequest {
  let url = t.url;
  const query: string[] = [];
  const body: Record<string, unknown> = {};
  for (const [n, p] of Object.entries(t.params)) {
    const v = args[n];
    if (v === undefined || v === null || v === '') continue;
    if (p.in === 'path') url = url.split(`{${n}}`).join(encodeURIComponent(String(v)));
    else if (p.in === 'query') query.push(`${encodeURIComponent(n)}=${encodeURIComponent(typeof v === 'object' ? JSON.stringify(v) : String(v))}`);
    else body[n] = v;
  }
  if (query.length) url += (url.includes('?') ? '&' : '?') + query.join('&');
  return { method: t.method, url, ...(t.method !== 'GET' && Object.keys(body).length ? { body: JSON.stringify(body) } : {}) };
}

/** A custom tool as a sandbox-style tool the interpreter can run. */
export function customToolDef(t: CustomTool, http?: HttpClient): ToolDef<any> & { run: (s: any, a: Record<string, unknown>) => Promise<ToolResult> } {
  const params: Record<string, ParamDef> = {};
  for (const [n, p] of Object.entries(t.params)) params[n] = { type: p.type, description: p.description, required: p.required, enum: p.enum };
  return {
    description: t.description,
    label: t.name,
    params,
    write: t.method !== 'GET',
    run: async (_s, args) => {
      if (!http) return { ok: false, error: 'Custom tools are not available here.' };
      const bad = checkCustomTool(t);
      if (bad.length) return { ok: false, error: bad[0] };
      const req = buildRequest(t, args);
      if (isBlockedHost(new URL(req.url).hostname)) return { ok: false, error: 'That host is not allowed.' };
      let res: HttpResponse;
      try {
        res = await http(req);
      } catch (e: any) {
        return { ok: false, error: `Could not reach the API. ${String(e?.message || e).slice(0, 160)}` };
      }
      const text = String(res.body ?? '');
      if (res.status >= 400) return { ok: false, error: `HTTP ${res.status}: ${text.slice(0, 300)}` };
      let parsed: unknown = text;
      try {
        parsed = JSON.parse(text);
      } catch {
        /* not JSON: keep the text */
      }
      const out = JSON.stringify(parsed);
      return { ok: true, result: out.length > CUSTOM_LIMITS.response ? { truncated: true, text: out.slice(0, CUSTOM_LIMITS.response) } : parsed };
    },
  };
}

// ---------------------------------------------------------------------------
// OpenAPI 3 import
// ---------------------------------------------------------------------------

const snake = (s: string) =>
  s
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toLowerCase()
    .slice(0, 40);

const typeOf = (schema: any): CustomParam['type'] => (['string', 'number', 'boolean', 'object', 'array'].includes(schema?.type) ? schema.type : schema?.type === 'integer' ? 'number' : 'string');

/** Turn an OpenAPI 3 document into custom tools (first 20 operations). */
export function openApiToTools(doc: any): { tools: CustomTool[]; skipped: string[] } {
  const skipped: string[] = [];
  const base = String(doc?.servers?.[0]?.url || '').replace(/\/+$/, '');
  const tools: CustomTool[] = [];
  for (const [path, ops] of Object.entries<any>(doc?.paths || {})) {
    for (const m of ['get', 'post', 'put', 'delete']) {
      const op = ops?.[m];
      if (!op) continue;
      if (tools.length >= 20) {
        skipped.push(`${m.toUpperCase()} ${path}: only the first 20 operations are imported`);
        continue;
      }
      const name = snake(op.operationId || `${m}_${path}`);
      const params: Record<string, CustomParam> = {};
      for (const p of [...(ops.parameters || []), ...(op.parameters || [])]) {
        if (!p?.name || !['path', 'query'].includes(p.in)) continue;
        params[p.name] = { type: typeOf(p.schema), in: p.in, required: !!p.required || p.in === 'path', ...(p.description ? { description: String(p.description).slice(0, 200) } : {}), ...(Array.isArray(p.schema?.enum) ? { enum: p.schema.enum.map(String) } : {}) };
      }
      const schema = op.requestBody?.content?.['application/json']?.schema;
      const req: string[] = schema?.required || [];
      for (const [n, s] of Object.entries<any>(schema?.properties || {})) params[n] = { type: typeOf(s), in: 'body', required: req.includes(n), ...(s?.description ? { description: String(s.description).slice(0, 200) } : {}) };
      const t: CustomTool = { name, description: String(op.summary || op.description || `${m.toUpperCase()} ${path}`).slice(0, CUSTOM_LIMITS.description), method: m.toUpperCase() as HttpMethod, url: `${base}${path}`, params };
      const errors = checkCustomTool(t, tools.map((x) => x.name));
      if (errors.length) skipped.push(`${m.toUpperCase()} ${path}: ${errors[0]}`);
      else tools.push(t);
    }
  }
  return { tools, skipped };
}
