// appLogger — Dev-build-only 3-day rolling diagnostic log ring buffer.
// Strictly gated to __DEV__: in release builds every hook is a zero-cost no-op.
// Tracks warnings, errors, uncaught JS crashes, React boundary crashes,
// lifecycle transitions, tagged background/geofence events, and sudden exits
// (previous session disappeared while active without backgrounding cleanly).

import { AppState, Platform, Share, type AppStateStatus } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

export const LOG_STORAGE_KEY = 'sg_diagnostic_logs_v1';
export const SESSION_STORAGE_KEY = 'sg_session_state_v1';
export const RETENTION_MS = 3 * 24 * 60 * 60 * 1000; // 3 days
export const MAX_ENTRIES = 1200;
export const MAX_MESSAGE_LEN = 500;
export const MAX_STACK_LEN = 900;
export const MAX_EXPORT_CHARS = 120_000;
const DEDUPE_WINDOW_MS = 5_000;
const FLUSH_DEBOUNCE_MS = 600;
const HEARTBEAT_MS = 60_000;

const TAGGED_LOG_RE =
  /^\[(GeofenceTask|GeofenceService|RemotePoll|RemotePolling|ForegroundService|StateDetector|AppContext|AuthService)\]/;

export type LogLevel = 'info' | 'warn' | 'error' | 'fatal' | 'event';

export interface LogEntry {
  t: number;
  l: LogLevel;
  tag: string;
  m: string;
  s?: string;
}

export interface SessionState {
  sessionId: string;
  startedAt: number;
  lastAliveAt: number;
  lastState: AppStateStatus | string;
  cleanBackgrounded: boolean;
  lastFatalAt?: number;
}

export interface LogSummary {
  count: number;
  errorCount: number;
  fatalCount: number;
  suddenExits: number;
  oldestAt: number | null;
  newestAt: number | null;
}

const isDevBuild = (): boolean =>
  (typeof __DEV__ !== 'undefined' && __DEV__) ||
  (typeof process !== 'undefined' && process.env?.EXPO_PUBLIC_DEV_LOGS === '1');

export function redactSecrets(input: string): string {
  return input
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [REDACTED]')
    .replace(/((?:password|refresh_token|access_token)=)[^&\s]+/gi, '$1[REDACTED]')
    .replace(/("(?:password|refresh_token|access_token)"\s*:\s*")[^"]*(")/gi, '$1[REDACTED]$2');
}

function truncate(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  return `${text.slice(0, Math.max(0, maxLen - 1))}…`;
}

function formatArg(arg: unknown): string {
  if (arg instanceof Error) {
    return arg.message ? `${arg.name}: ${arg.message}` : arg.name;
  }
  if (typeof arg === 'string') return arg;
  try {
    return JSON.stringify(arg);
  } catch {
    return String(arg);
  }
}

export function pruneLogs(entries: LogEntry[], now = Date.now()): LogEntry[] {
  const cutoff = now - RETENTION_MS;
  const fresh = entries.filter((e) => e && Number.isFinite(e.t) && e.t >= cutoff);
  if (fresh.length <= MAX_ENTRIES) return fresh;
  return fresh.slice(fresh.length - MAX_ENTRIES);
}

export function detectSuddenExit(
  prev: SessionState | null,
  now = Date.now(),
): LogEntry | null {
  if (!prev || prev.lastState !== 'active' || prev.cleanBackgrounded) return null;
  const aliveAgoSec = Math.max(0, Math.round((now - prev.lastAliveAt) / 1000));
  const detail = [
    `prevSession=${prev.sessionId}`,
    `started=${new Date(prev.startedAt).toISOString()}`,
    `lastAlive=${new Date(prev.lastAliveAt).toISOString()} (${aliveAgoSec}s ago)`,
    prev.lastFatalAt ? `precededByFatal=${new Date(prev.lastFatalAt).toISOString()}` : 'noJsFatalRecorded=true',
  ].join(', ');
  return {
    t: now,
    l: 'error',
    tag: 'sudden-exit',
    m: prev.lastFatalAt
      ? 'Previous session exited while active after a fatal JS error'
      : 'Previous session exited unexpectedly while active (possible crash/OOM/kill)',
    s: detail,
  };
}

export function summarizeLogs(entries: LogEntry[]): LogSummary {
  let errorCount = 0;
  let fatalCount = 0;
  let suddenExits = 0;
  let oldestAt: number | null = null;
  let newestAt: number | null = null;

  for (const e of entries) {
    if (e.l === 'error' || e.l === 'fatal') errorCount++;
    if (e.l === 'fatal') fatalCount++;
    if (e.tag === 'sudden-exit') suddenExits++;
    if (oldestAt === null || e.t < oldestAt) oldestAt = e.t;
    if (newestAt === null || e.t > newestAt) newestAt = e.t;
  }
  return { count: entries.length, errorCount, fatalCount, suddenExits, oldestAt, newestAt };
}

function formatLine(e: LogEntry): string {
  const ts = new Date(e.t).toISOString().replace('T', ' ').replace('Z', '');
  const base = `${ts} [${e.l.toUpperCase()}][${e.tag}] ${e.m}`;
  return e.s ? `${base}\n  ${e.s.replace(/\n/g, '\n  ')}` : base;
}

export function formatLogReport(
  entries: LogEntry[],
  meta: { platform?: string; osVersion?: string | number; now?: number } = {},
): string {
  const now = meta.now ?? Date.now();
  const pruned = pruneLogs(entries, now);
  const summary = summarizeLogs(pruned);
  const header = [
    'SolarGuard Diagnostic Logs (Dev Build · 3-Day Window)',
    `Exported: ${new Date(now).toISOString()}`,
    `Platform: ${meta.platform ?? Platform.OS} ${meta.osVersion ?? Platform.Version}`,
    `Entries: ${summary.count} | Errors/Fatals: ${summary.errorCount} (${summary.fatalCount} fatal) | Sudden exits: ${summary.suddenExits}`,
    summary.oldestAt && summary.newestAt
      ? `Range: ${new Date(summary.oldestAt).toISOString()} → ${new Date(summary.newestAt).toISOString()}`
      : 'Range: (empty)',
    '------------------------------------------------------------',
  ].join('\n');

  if (pruned.length === 0) return `${header}\nNo log entries recorded in the last 3 days.`;

  const lines: string[] = [];
  let total = header.length + 1;
  // Pack from newest backwards so the most recent logs always survive export caps.
  for (let i = pruned.length - 1; i >= 0; i--) {
    const line = formatLine(pruned[i]);
    if (total + line.length + 1 > MAX_EXPORT_CHARS) {
      lines.push(`… (${i + 1} older entries omitted for share size limit)`);
      break;
    }
    lines.push(line);
    total += line.length + 1;
  }
  lines.reverse();
  return `${header}\n${lines.join('\n')}`;
}

// ─── Dev-build singleton logger ───────────────────────────────────────────────

let installed = false;
let pending: LogEntry[] = [];
let flushTimer: ReturnType<typeof setTimeout> | null = null;
let flushQueue: Promise<void> = Promise.resolve();
let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
let lastDedupe = { key: '', at: 0 };
let session: SessionState | null = null;

const getStorage = () => AsyncStorage;

async function persistPending(): Promise<void> {
  if (pending.length === 0) return;
  const batch = pending;
  pending = [];

  try {
    const raw = await getStorage().getItem(LOG_STORAGE_KEY);
    let existing: LogEntry[] = [];
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) existing = parsed;
    }
    const merged = pruneLogs([...existing, ...batch], Date.now());
    await getStorage().setItem(LOG_STORAGE_KEY, JSON.stringify(merged));
  } catch {
    // Never let logging crash or loop into console.error.
  }
}

function flushNow(): Promise<void> {
  if (!isDevBuild()) return Promise.resolve();
  if (flushTimer) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
  flushQueue = flushQueue.catch(() => {}).then(persistPending);
  return flushQueue;
}

function scheduleFlush(): void {
  if (flushTimer) return;
  flushTimer = setTimeout(() => {
    flushTimer = null;
    flushNow().catch(() => {});
  }, FLUSH_DEBOUNCE_MS);
}

function writeSession(next: SessionState): void {
  session = next;
  getStorage().setItem(SESSION_STORAGE_KEY, JSON.stringify(next)).catch(() => {});
}

function record(level: LogLevel, tag: string, message: string, stack?: string, immediate = false): void {
  if (!isDevBuild()) return;
  const now = Date.now();
  const safeMsg = truncate(redactSecrets(message), MAX_MESSAGE_LEN);
  const safeStack = stack ? truncate(redactSecrets(stack), MAX_STACK_LEN) : undefined;
  const dedupeKey = `${level}|${tag}|${safeMsg}`;

  if (level !== 'fatal' && dedupeKey === lastDedupe.key && now - lastDedupe.at < DEDUPE_WINDOW_MS) {
    return;
  }
  lastDedupe = { key: dedupeKey, at: now };

  pending.push({ t: now, l: level, tag, m: safeMsg, ...(safeStack ? { s: safeStack } : {}) });
  if (pending.length > 200) pending = pending.slice(pending.length - 200);

  if (immediate || level === 'fatal') {
    flushNow().catch(() => {});
  } else {
    scheduleFlush();
  }
}

function startHeartbeat(): void {
  if (heartbeatTimer) return;
  heartbeatTimer = setInterval(() => {
    if (session && session.lastState === 'active') {
      writeSession({ ...session, lastAliveAt: Date.now() });
    }
  }, HEARTBEAT_MS);
}

function stopHeartbeat(): void {
  if (!heartbeatTimer) return;
  clearInterval(heartbeatTimer);
  heartbeatTimer = null;
}

async function initSessionCheck(): Promise<void> {
  const now = Date.now();
  const nextSession: SessionState = {
    sessionId: `${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    startedAt: now,
    lastAliveAt: now,
    lastState: AppState.currentState || 'active',
    cleanBackgrounded: false,
  };

  try {
    const raw = await getStorage().getItem(SESSION_STORAGE_KEY);
    if (raw) {
      const prev = JSON.parse(raw) as SessionState;
      const suddenExit = detectSuddenExit(prev, now);
      if (suddenExit) {
        pending.push(suddenExit);
      }
    }
  } catch {
    // Ignore corrupt session marker.
  }

  writeSession(nextSession);
  record('event', 'lifecycle', `App session started (${nextSession.sessionId}, state=${nextSession.lastState})`, undefined, true);
  if (nextSession.lastState === 'active') startHeartbeat();
}

export const AppLogger = {
  get enabled(): boolean {
    return isDevBuild();
  },

  install(): void {
    if (!isDevBuild() || installed) return;
    installed = true;

    // 1. Intercept console.warn / error and tagged domain console.log lines.
    const origLog = console.log.bind(console);
    const origWarn = console.warn.bind(console);
    const origError = console.error.bind(console);

    console.log = (...args: unknown[]) => {
      origLog(...args);
      const first = typeof args[0] === 'string' ? args[0] : '';
      const match = first.match(TAGGED_LOG_RE);
      if (match) {
        record('event', match[1].toLowerCase(), args.map(formatArg).join(' '));
      }
    };

    console.warn = (...args: unknown[]) => {
      origWarn(...args);
      const msg = args.map(formatArg).join(' ');
      if (msg.includes('InteractionManager has been deprecated')) return;
      record('warn', 'console', msg);
    };

    console.error = (...args: unknown[]) => {
      origError(...args);
      const errObj = args.find((a) => a instanceof Error) as Error | undefined;
      record('error', 'console', args.map(formatArg).join(' '), errObj?.stack);
    };

    // 2. Capture uncaught JS exceptions before delegating to the default handler.
    const errorUtils = (globalThis as { ErrorUtils?: { getGlobalHandler?: () => (e: unknown, isFatal?: boolean) => void; setGlobalHandler?: (h: (e: unknown, isFatal?: boolean) => void) => void } }).ErrorUtils;
    if (errorUtils?.setGlobalHandler) {
      const prevHandler = errorUtils.getGlobalHandler?.();
      errorUtils.setGlobalHandler((error: unknown, isFatal?: boolean) => {
        const err = error instanceof Error ? error : new Error(String(error));
        if (session) {
          writeSession({ ...session, lastFatalAt: Date.now() });
        }
        record(
          isFatal ? 'fatal' : 'error',
          'uncaught',
          err.message || String(error),
          err.stack,
          true,
        );
        if (prevHandler) prevHandler(error, isFatal);
      });
    }

    // 3. Track unhandled promise rejections on Hermes when exposed.
    const hermes = (globalThis as { HermesInternal?: { enablePromiseRejectionTracker?: (opts: { allRejections?: boolean; onUnhandled?: (id: number, error: unknown) => void }) => void } }).HermesInternal;
    if (typeof hermes?.enablePromiseRejectionTracker === 'function') {
      try {
        hermes.enablePromiseRejectionTracker({
          allRejections: true,
          onUnhandled: (_id, error) => {
            const err = error instanceof Error ? error : new Error(String(error));
            record('error', 'promise', `Unhandled rejection: ${err.message}`, err.stack, true);
          },
        });
      } catch {
        // Ignore if runtime disallows overriding rejection tracker.
      }
    }

    // 4. Detect sudden exit of the previous session and track AppState transitions.
    initSessionCheck().catch(() => {});

    AppState.addEventListener('change', (nextState) => {
      const prevState = session?.lastState ?? 'unknown';
      const now = Date.now();
      if (nextState === 'active') {
        if (session) {
          writeSession({ ...session, lastAliveAt: now, lastState: nextState, cleanBackgrounded: false });
        }
        startHeartbeat();
        record('event', 'lifecycle', `AppState ${prevState} -> active`);
      } else {
        stopHeartbeat();
        if (session) {
          writeSession({ ...session, lastAliveAt: now, lastState: nextState, cleanBackgrounded: true });
        }
        record('event', 'lifecycle', `AppState ${prevState} -> ${nextState}`, undefined, true);
      }
    });
  },

  info(tag: string, message: string): void {
    record('info', tag, message);
  },

  warn(tag: string, message: string, detail?: string): void {
    record('warn', tag, message, detail);
  },

  error(tag: string, message: string, detail?: string): void {
    record('error', tag, message, detail);
  },

  fatal(tag: string, message: string, stack?: string): void {
    if (session) {
      writeSession({ ...session, lastFatalAt: Date.now() });
    }
    record('fatal', tag, message, stack, true);
  },

  flush: flushNow,

  async getLogs(): Promise<LogEntry[]> {
    if (!isDevBuild()) return [];
    await flushNow();
    try {
      const raw = await getStorage().getItem(LOG_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      const pruned = pruneLogs(parsed, Date.now());
      if (pruned.length !== parsed.length) {
        await getStorage().setItem(LOG_STORAGE_KEY, JSON.stringify(pruned));
      }
      return pruned;
    } catch {
      return [];
    }
  },

  async getSummary(): Promise<LogSummary> {
    const logs = await this.getLogs();
    return summarizeLogs(logs);
  },

  async shareLogs(): Promise<void> {
    if (!isDevBuild()) return;
    const logs = await this.getLogs();
    const message = formatLogReport(logs);
    await Share.share({ title: 'SolarGuard 3-Day Logs', message });
  },

  async clearLogs(): Promise<void> {
    if (!isDevBuild()) return;
    pending = [];
    if (flushTimer) {
      clearTimeout(flushTimer);
      flushTimer = null;
    }
    await flushQueue.catch(() => {});
    await getStorage().removeItem(LOG_STORAGE_KEY).catch(() => {});
  },
};
