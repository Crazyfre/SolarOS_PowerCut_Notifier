const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createLoader } = require('./helpers.cjs');

function loadLogger(isDev = true, envFlag = undefined) {
  const store = new Map();
  const prevDev = global.__DEV__;
  const prevEnv = process.env.EXPO_PUBLIC_DEV_LOGS;
  global.__DEV__ = isDev;
  if (envFlag === undefined) delete process.env.EXPO_PUBLIC_DEV_LOGS;
  else process.env.EXPO_PUBLIC_DEV_LOGS = envFlag;

  const mockAsyncStorage = {
    getItem: async (k) => store.get(k) ?? null,
    setItem: async (k, v) => { store.set(k, v); },
    removeItem: async (k) => { store.delete(k); },
  };
  const loader = createLoader({
    'react-native': {
      AppState: { currentState: 'active', addEventListener: () => ({ remove() {} }) },
      Platform: { OS: 'android', Version: 36 },
      Share: { share: async () => ({}) },
    },
    '@react-native-async-storage/async-storage': {
      __esModule: true,
      default: mockAsyncStorage,
    },
  });
  const mod = loader('src/services/appLogger.ts');
  return {
    mod,
    store,
    restore: () => {
      global.__DEV__ = prevDev;
      if (prevEnv === undefined) delete process.env.EXPO_PUBLIC_DEV_LOGS;
      else process.env.EXPO_PUBLIC_DEV_LOGS = prevEnv;
    },
  };
}

test('pruneLogs drops entries older than 3 days and caps at MAX_ENTRIES', () => {
  const { mod, restore } = loadLogger(true);
  try {
    const now = Date.UTC(2026, 11, 21, 12, 0, 0);
    const oldEntry = { t: now - mod.RETENTION_MS - 1000, l: 'info', tag: 'test', m: 'too old' };
    const freshEntries = Array.from({ length: mod.MAX_ENTRIES + 25 }, (_, i) => ({
      t: now - (mod.MAX_ENTRIES + 25 - i) * 1000,
      l: 'info',
      tag: 'test',
      m: `entry-${i}`,
    }));
    const pruned = mod.pruneLogs([oldEntry, ...freshEntries], now);
    assert.equal(pruned.length, mod.MAX_ENTRIES);
    assert.equal(pruned[0].m, 'entry-25');
    assert.equal(pruned[pruned.length - 1].m, `entry-${mod.MAX_ENTRIES + 24}`);
  } finally {
    restore();
  }
});

test('redactSecrets strips bearer tokens and password/token fields', () => {
  const { mod, restore } = loadLogger(true);
  try {
    const raw = 'Authorization: Bearer abc.def-123 password=mysecret&refresh_token=xyz99 {"access_token":"tok123"}';
    const clean = mod.redactSecrets(raw);
    assert.equal(clean.includes('abc.def-123'), false);
    assert.equal(clean.includes('mysecret'), false);
    assert.equal(clean.includes('xyz99'), false);
    assert.equal(clean.includes('tok123'), false);
    assert.match(clean, /Bearer \[REDACTED\]/);
  } finally {
    restore();
  }
});

test('detectSuddenExit flags active crashes/kills and ignores clean backgrounding', () => {
  const { mod, restore } = loadLogger(true);
  try {
    const now = Date.UTC(2026, 11, 21, 12, 0, 0);
    const clean = {
      sessionId: 's1',
      startedAt: now - 60_000,
      lastAliveAt: now - 10_000,
      lastState: 'background',
      cleanBackgrounded: true,
    };
    assert.equal(mod.detectSuddenExit(clean, now), null);

    const killed = {
      sessionId: 's2',
      startedAt: now - 120_000,
      lastAliveAt: now - 30_000,
      lastState: 'active',
      cleanBackgrounded: false,
    };
    const entry = mod.detectSuddenExit(killed, now);
    assert.ok(entry);
    assert.equal(entry.tag, 'sudden-exit');
    assert.equal(entry.l, 'error');
    assert.match(entry.s, /noJsFatalRecorded=true/);

    const crashed = { ...killed, lastFatalAt: now - 25_000 };
    const fatalEntry = mod.detectSuddenExit(crashed, now);
    assert.match(fatalEntry.m, /fatal JS error/i);
    assert.match(fatalEntry.s, /precededByFatal=/);
  } finally {
    restore();
  }
});

test('formatLogReport summarizes counts and keeps newest entries under size cap', () => {
  const { mod, restore } = loadLogger(true);
  try {
    const now = Date.UTC(2026, 11, 21, 12, 0, 0);
    const entries = [
      { t: now - 5000, l: 'event', tag: 'lifecycle', m: 'App session started' },
      { t: now - 4000, l: 'error', tag: 'sudden-exit', m: 'Previous session exited unexpectedly' },
      ...Array.from({ length: 400 }, (_, i) => ({
        t: now - 3000 + i,
        l: 'info',
        tag: 'spam',
        m: `m-${i}-${'x'.repeat(400)}`,
      })),
    ];
    const report = mod.formatLogReport(entries, { platform: 'android', osVersion: 36, now });
    assert.ok(report.length <= mod.MAX_EXPORT_CHARS + 200);
    assert.match(report, /Sudden exits: 1/);
    assert.match(report, /m-399-/);
    assert.match(report, /older entries omitted/);
  } finally {
    restore();
  }
});

test('AppLogger is a strict no-op when __DEV__ is false and flag is unset', async () => {
  const { mod, store, restore } = loadLogger(false);
  try {
    assert.equal(mod.AppLogger.enabled, false);
    const origWarn = console.warn;
    mod.AppLogger.install();
    assert.equal(console.warn, origWarn);
    mod.AppLogger.error('test', 'should not persist');
    mod.AppLogger.fatal('test', 'should not persist');
    await mod.AppLogger.flush();
    assert.equal(store.size, 0);
    assert.deepEqual(await mod.AppLogger.getLogs(), []);
  } finally {
    restore();
  }
});

test('AppLogger enables in standalone dev-log build when EXPO_PUBLIC_DEV_LOGS=1', async () => {
  const { mod, store, restore } = loadLogger(false, '1');
  try {
    assert.equal(mod.AppLogger.enabled, true);
    mod.AppLogger.error('test', 'standalone log entry');
    await mod.AppLogger.flush();
    assert.ok(store.has(mod.LOG_STORAGE_KEY));
    const logs = await mod.AppLogger.getLogs();
    assert.equal(logs.length, 1);
    assert.equal(logs[0].m, 'standalone log entry');
  } finally {
    restore();
  }
});
