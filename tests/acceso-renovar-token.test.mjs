// Token del directorio común: se renueva al pedir si venció mientras la pestaña dormía; varias peticiones comparten una sola
// renovación; sin red no se cierra la sesión; si Google rechaza la renovación, sí.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { transformSync } from 'esbuild';

const dir = mkdtempSync(join(tmpdir(), 'siio-acceso-'));
const file = join(dir, 'acceso.mjs');
writeFileSync(file, transformSync(readFileSync('src/accesoSecurityOps.ts', 'utf8'), { loader: 'ts', format: 'esm', target: 'es2020' }).code);

const almacen = new Map();
globalThis.sessionStorage = { getItem: k => almacen.get(k) ?? null, setItem: (k, v) => almacen.set(k, v), removeItem: k => almacen.delete(k) };
const CLAVE = 'siio.sesion.securityops';
const m = await import(`file://${file}`);

let renovaciones = 0;
let modo = 'ok';
globalThis.fetch = async (url) => {
  if (String(url).startsWith('/api/acceso/securityops')) return new Response(JSON.stringify({ enabled: true, projectId: 'p', apiKey: 'k', modo: 'directorio' }));
  if (String(url).startsWith('https://securetoken.googleapis.com/')) {
    renovaciones++;
    if (modo === 'sin-red') throw new TypeError('Failed to fetch');
    if (modo === 'rechazo') return new Response(JSON.stringify({ error: { message: 'TOKEN_EXPIRED' } }), { status: 400 });
    await new Promise(r => setTimeout(r, 20));
    return new Response(JSON.stringify({ id_token: `nuevo-${renovaciones}`, refresh_token: 'r2', expires_in: '3600' }));
  }
  throw new Error(`fetch inesperado ${url}`);
};
const vencida = () => almacen.set(CLAVE, JSON.stringify({ idToken: 'viejo', refreshToken: 'r1', email: 'a@b.co', venceEn: Date.now() - 60_000 }));

test('sin sesión del directorio devuelve null (se usa la de Supabase)', async () => {
  almacen.clear();
  assert.equal(await m.tokenVigente(), null);
});

test('token vigente: no renueva', async () => {
  almacen.set(CLAVE, JSON.stringify({ idToken: 'vigente', refreshToken: 'r1', email: 'a@b.co', venceEn: Date.now() + 30 * 60_000 }));
  renovaciones = 0;
  assert.equal(await m.tokenVigente(), 'vigente');
  assert.equal(renovaciones, 0);
});

test('⚠️ token vencido (pestaña dormida): renueva antes de pedir, y cinco peticiones a la vez comparten una renovación', async () => {
  vencida(); renovaciones = 0; modo = 'ok';
  const tokens = await Promise.all([1, 2, 3, 4, 5].map(() => m.tokenVigente()));
  assert.equal(renovaciones, 1);
  assert.deepEqual(new Set(tokens), new Set(['nuevo-1']));
});

test('forzar renueva aunque el token parezca vigente (el servidor respondió 401)', async () => {
  almacen.set(CLAVE, JSON.stringify({ idToken: 'vigente', refreshToken: 'r1', email: 'a@b.co', venceEn: Date.now() + 30 * 60_000 }));
  renovaciones = 0; modo = 'ok';
  assert.equal(await m.tokenVigente(true), 'nuevo-1');
});

test('sin red al renovar: la sesión NO se cierra', async () => {
  vencida(); modo = 'sin-red';
  await m.tokenVigente();
  assert.ok(m.sesionGuardada(), 'la sesión sigue guardada para reintentar');
});

test('Google rechaza la renovación: la sesión se cierra', async () => {
  vencida(); modo = 'rechazo';
  assert.equal(await m.tokenVigente(), null);
  assert.equal(m.sesionGuardada(), null);
});

test.after(() => { m.salirDeSecurityOps?.(); setTimeout(() => process.exit(0), 10); });
