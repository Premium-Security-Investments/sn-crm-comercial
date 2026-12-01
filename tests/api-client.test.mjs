import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { transformSync } from 'esbuild';

const outDir = mkdtempSync(join(tmpdir(), 'siio-api-client-'));
const outPath = join(outDir, 'apiClient.mjs');
writeFileSync(outPath, transformSync(readFileSync('src/apiClient.ts', 'utf8'), { loader: 'ts', format: 'esm', target: 'es2020' }).code);
const { api, setApiAccessToken } = await import(`file://${outPath}`);

const originalFetch = globalThis.fetch;
try {
  let request;
  globalThis.fetch = async (url, options) => {
    request = { url, options };
    return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
  setApiAccessToken('access-token');
  assert.deepEqual(await api('/api/siio/bootstrap'), { ok: true });
  assert.equal(request.url, '/api/siio/bootstrap');
  assert.equal(request.options.headers.Authorization, 'Bearer access-token');
  assert.equal(request.options.headers['Content-Type'], 'application/json');

  setApiAccessToken(null);
  await api('/api/bootstrap', { headers: { 'X-Request-ID': 'trace-1' } });
  assert.equal(request.options.headers.Authorization, undefined);
  assert.equal(request.options.headers['X-Request-ID'], 'trace-1');
} finally {
  globalThis.fetch = originalFetch;
}

console.log('SIIO API client authorization contract OK');

// Sesión del directorio: token vigente antes de pedir y un reintento tras 401 (30-nov: `firebase_token_expired` al volver).
const { setApiTokenProvider } = await import(`file://${outPath}`);
try {
  const vistos = [];
  let renovado = false;
  globalThis.fetch = async (url, options) => {
    vistos.push(options.headers.Authorization);
    const ok = options.headers.Authorization === 'Bearer nuevo';
    return new Response(JSON.stringify(ok ? { ok: true } : { error: 'Sesión inválida o vencida.' }), { status: ok ? 200 : 401 });
  };
  setApiAccessToken('viejo');
  setApiTokenProvider(async forzar => { if (forzar) renovado = true; return renovado ? 'nuevo' : 'viejo'; });
  assert.deepEqual(await api('/api/bootstrap'), { ok: true });
  assert.deepEqual(vistos, ['Bearer viejo', 'Bearer nuevo'], 'tras el 401 renueva una vez y repite');

  // Si la renovación no da un token distinto, no repite: devuelve el 401 tal cual.
  vistos.length = 0; renovado = false;
  setApiTokenProvider(async () => 'viejo');
  await assert.rejects(api('/api/bootstrap'), err => err.status === 401);
  assert.deepEqual(vistos, ['Bearer viejo']);

  // Sin sesión del directorio (proveedor devuelve null) se usa el token conocido (Supabase).
  vistos.length = 0;
  setApiTokenProvider(async () => null);
  setApiAccessToken('nuevo');
  await api('/api/bootstrap');
  assert.deepEqual(vistos, ['Bearer nuevo']);
} finally {
  globalThis.fetch = originalFetch;
  setApiTokenProvider(null);
}
console.log('SIIO API client token renewal contract OK');
