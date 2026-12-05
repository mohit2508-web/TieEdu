/**
 * TiEEdu Exam E4b: control-room rules (TIEEDU_EXAM_PORTAL_PLAN.md §6.2, §5).
 * Pure: no I/O, the clock is passed in.
 */

export type Severity = 'high' | 'medium' | 'low' | 'info';

/** How serious each recorded event is for a live proctor. A flag is never a verdict. */
export const EVENT_SEVERITY: Record<string, Severity> = {
  multiple_faces: 'high',
  phone_detected: 'high',
  multi_screen: 'high',
  screen_share_stopped: 'high',
  screen_not_monitor: 'high',
  camera_off: 'high',
  side_cam_lost: 'high',
  devtools: 'high',
  invigilator_incident: 'high',
  text_jump: 'medium',
  no_face: 'medium',
  voice: 'medium',
  focus_lost: 'medium',
  fullscreen_exit: 'medium',
  print_screen: 'medium',
  copy: 'low',
  paste: 'low',
  context_menu: 'low',
  zoom: 'low',
  offline: 'info',
  online: 'info',
  resume: 'info',
};
export const severityOf = (type: string): Severity => EVENT_SEVERITY[type] ?? 'low';
export const SEVERITY_RANK: Record<Severity, number> = { high: 3, medium: 2, low: 1, info: 0 };

/** The candidate's page checks in every few seconds; silence longer than this = disconnected. */
export const ONLINE_MS = 20_000;
/** Only write last_seen_at when it is older than this (fewer writes with 1000 candidates). */
export const HEARTBEAT_WRITE_MS = 8_000;
/** Plan §5: a live proctor ends an attempt; the Proctor Lead must decide within 10 minutes. */
export const TERMINATE_DECIDE_MS = 10 * 60_000;
export const MESSAGE_MAX = 500;
export const HELP_GAP_MS = 20_000;

export type LiveStatus = 'not_started' | 'lobby' | 'in_exam' | 'paused' | 'on_hold' | 'disconnected' | 'submitted' | 'terminated';

export function liveStatus(
  a: { status: string | null; paused_at: Date | null; last_seen_at: Date | null; submit_reason: string | null } | null,
  terminationPending: boolean,
  now: Date
): LiveStatus {
  if (!a || !a.status) return 'not_started';
  if (a.status === 'submitted') return a.submit_reason === 'terminated' ? 'terminated' : 'submitted';
  if (a.status === 'lobby') return 'lobby';
  if (a.paused_at) return terminationPending ? 'on_hold' : 'paused';
  if (!a.last_seen_at || now.getTime() - new Date(a.last_seen_at).getTime() > ONLINE_MS) return 'disconnected';
  return 'in_exam';
}

/** Green / amber / red for the grid: red = a high flag or one warning from the limit. */
export function colour(flags: { high: number; medium: number }, strikes: number, limit: number): 'green' | 'amber' | 'red' {
  if (flags.high > 0 || (limit > 0 && strikes >= limit - 1 && strikes > 0)) return 'red';
  if (flags.medium > 0 || strikes > 0) return 'amber';
  return 'green';
}

/** While paused the clock stands still: the end moves forward by the time spent paused. */
export function effectiveEndsAt(endsAt: Date | null, pausedAt: Date | null, now: Date): Date | null {
  if (!endsAt) return null;
  if (!pausedAt) return endsAt;
  return new Date(endsAt.getTime() + Math.max(0, now.getTime() - new Date(pausedAt).getTime()));
}

/** Who may decide a termination: a different person from the one who asked. */
export const canDecideTermination = (requestedBy: string, decider: string) => requestedBy !== decider;
