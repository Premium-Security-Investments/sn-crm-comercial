import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  SecopDescargasEnPausaError,
  createSecopDownloadGate,
  createSupabaseSecopGateStore,
  secopDownloadOrigin,
} from '../verticales/licitaciones/secop-descargas-control.js';

function clock(start = Date.parse('2026-11-28T15:00:00Z')) {
  let t = start;
  const sleeps = [];
  return {
    now: () => t,
    sleep: async ms => { sleeps.push(ms); t += ms; },
    advance: ms => { t += ms; },
    sleeps,
  };
}

function memoryStore(initial = {}) {
  const rows = new Map(Object.entries(initial));
  return {
    rows,
    reads: 0,
    async read(origin) { this.reads += 1; return rows.get(origin) || null; },
    async write(origin, patch) { rows.set(origin, { ...(rows.get(origin) || {}), ...patch }); },
  };
}

const ok = () => ({ ok: true, status: 200 });

test('descargas en fila con intervalo mínimo entre una y otra', async () => {
  const c = clock();
  const gate = createSecopDownloadGate({ origin: 'host:t', minIntervalMs: 8000, now: c.now, sleep: c.sleep });
  let calls = 0;
  await Promise.all([1, 2, 3].map(() => gate.run(async () => { calls += 1; return ok(); })));
  assert.equal(calls, 3);
  assert.deepEqual(c.sleeps, [8000, 8000]);
});

test('un 403 pausa el origen y las siguientes no tocan la red', async () => {
  const c = clock();
  const store = memoryStore();
  const gate = createSecopDownloadGate({ store, origin: 'host:t', minIntervalMs: 0, pauseMs: 6 * 3600_000, now: c.now, sleep: c.sleep });
  let calls = 0;
  await assert.rejects(gate.run(async () => { calls += 1; return { ok: false, status: 403 }; }),
    error => error instanceof SecopDescargasEnPausaError && error.status === 403 && /respondió 403/.test(error.message));
  await assert.rejects(gate.run(async () => { calls += 1; return ok(); }), SecopDescargasEnPausaError);
  assert.equal(calls, 1, 'después del bloqueo no se vuelve a pedir nada');
  assert.equal(store.rows.get('host:t').lastStatus, 403);
  assert.equal(store.rows.get('host:t').pausedUntil, c.now() + 6 * 3600_000);
});

test('429 también pausa; 404 o 500 no (es un error del documento, no un bloqueo)', async () => {
  const c = clock();
  const gate = createSecopDownloadGate({ origin: 'host:t', minIntervalMs: 0, now: c.now, sleep: c.sleep });
  assert.equal((await gate.run(async () => ({ ok: false, status: 404 }))).status, 404);
  assert.equal((await gate.run(async () => ({ ok: false, status: 500 }))).status, 500);
  await assert.rejects(gate.run(async () => ({ ok: false, status: 429 })), SecopDescargasEnPausaError);
});

test('la pausa vence y se vuelve a descargar', async () => {
  const c = clock();
  const gate = createSecopDownloadGate({ origin: 'host:t', minIntervalMs: 0, pauseMs: 1000, now: c.now, sleep: c.sleep });
  await assert.rejects(gate.run(async () => ({ ok: false, status: 403 })));
  c.advance(1001);
  assert.equal((await gate.run(async () => ok())).status, 200);
});

test('otro servicio respeta la pausa guardada en la base para el mismo origen', async () => {
  const c = clock();
  const store = memoryStore({ 'host:t': { pausedUntil: c.now() + 3600_000 } });
  const gate = createSecopDownloadGate({ store, origin: 'host:t', minIntervalMs: 0, now: c.now, sleep: c.sleep });
  let calls = 0;
  await assert.rejects(gate.run(async () => { calls += 1; return ok(); }), SecopDescargasEnPausaError);
  assert.equal(calls, 0);
  const otherOrigin = createSecopDownloadGate({ store, origin: 'cloud-run:siio', minIntervalMs: 0, now: c.now, sleep: c.sleep });
  assert.equal((await otherOrigin.run(async () => ok())).status, 200, 'el bloqueo es por IP: otro origen sigue');
});

test('si la tabla no existe (migración sin correr) la pausa sigue valiendo en memoria', async () => {
  const c = clock();
  const store = { async read() { throw new Error('relation "psi_secop_download_gate" does not exist'); }, async write() { throw new Error('no table'); } };
  const logs = [];
  const gate = createSecopDownloadGate({ store, origin: 'host:t', minIntervalMs: 0, now: c.now, sleep: c.sleep, log: e => logs.push(e.event) });
  assert.equal((await gate.run(async () => ok())).status, 200);
  await assert.rejects(gate.run(async () => ({ ok: false, status: 403 })));
  await assert.rejects(gate.run(async () => ok()), SecopDescargasEnPausaError);
  assert.ok(logs.includes('secop_download_gate_store_read_failed'));
  assert.ok(logs.includes('secop_download_gate_store_write_failed'));
});

test('un error de red no bloquea la fila para las siguientes', async () => {
  const c = clock();
  const gate = createSecopDownloadGate({ origin: 'host:t', minIntervalMs: 0, now: c.now, sleep: c.sleep });
  await assert.rejects(gate.run(async () => { throw new Error('ECONNRESET'); }), /ECONNRESET/);
  assert.equal((await gate.run(async () => ok())).status, 200);
});

test('origen: variable explícita, luego Cloud Run, luego el nombre del servidor', () => {
  assert.equal(secopDownloadOrigin({ SECOP_DOWNLOAD_ORIGIN: 'vm-1' }, 'h'), 'vm-1');
  assert.equal(secopDownloadOrigin({ K_SERVICE: 'siio' }, 'h'), 'cloud-run:siio');
  assert.equal(secopDownloadOrigin({}, 'psi-agentes-1'), 'host:psi-agentes-1');
});

test('store de Supabase: lee y escribe la fila del origen', async () => {
  const calls = [];
  const database = {
    from(table) {
      const q = {
        select() { return q; },
        eq(col, val) { calls.push(['eq', table, col, val]); return q; },
        async maybeSingle() { return { data: { paused_until: '2026-11-28T21:00:00.000Z' }, error: null }; },
        async upsert(row, opts) { calls.push(['upsert', table, row, opts]); return { error: null }; },
      };
      return q;
    },
  };
  const store = createSupabaseSecopGateStore(database);
  assert.deepEqual(await store.read('host:t'), { pausedUntil: Date.parse('2026-11-28T21:00:00.000Z') });
  await store.write('host:t', { pausedUntil: 2000, lastStatus: 403, lastBlockedAt: 1000 });
  const upsert = calls.find(c => c[0] === 'upsert');
  assert.equal(upsert[1], 'psi_secop_download_gate');
  assert.equal(upsert[2].origin, 'host:t');
  assert.equal(upsert[2].last_status, 403);
  assert.deepEqual(upsert[3], { onConflict: 'origin' });
});

test('el backend descarga SECOP solo a través de la fila', () => {
  const source = readFileSync(new URL('../server/index.js', import.meta.url), 'utf8');
  const body = source.slice(source.indexOf('async function downloadSecopDocument'), source.indexOf('// ESU publica la descarga'));
  assert.match(body, /secopDownloadGate\(\)\.run\(\(\) => safeOfficialFetch\(doc\.url_descarga_documento\.url/);
  assert.equal((source.match(/url_descarga_documento\.url, SECOP_DOCUMENT_FETCH_POLICY/g) || []).length, 1);
});

test('la migración 242 crea la tabla sin acceso para anon/authenticated', () => {
  const sql = readFileSync(new URL('../supabase/migrations/242_secop_descargas_pausa.sql', import.meta.url), 'utf8');
  assert.match(sql, /create table if not exists public\.psi_secop_download_gate/);
  assert.match(sql, /enable row level security/);
  assert.match(sql, /revoke all on table public\.psi_secop_download_gate from anon, authenticated/);
});
