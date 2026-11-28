import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDirectorioCuentas, loginDirectorioActivo } from '../verticales/acceso/directorio-cuentas.js';
// El servidor exige estas variables al cargarse; VERCEL evita que abra un puerto. No se usa Supabase en estas pruebas.
process.env.NEXT_PUBLIC_SUPABASE_URL ||= 'http://127.0.0.1:9';
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'test-service-key';
process.env.VERCEL ||= '1';
const { ensureProfileDirectoryAfterCommit } = await import('../server/index.js');

const PROJECT = 'security-ops-e8534';

/** Directorio de Google simulado: guarda cuentas en memoria y registra cada llamada. */
function fakeIdentity(initial = []) {
  const accounts = new Map(initial.map(a => [a.email, { localId: a.uid, email: a.email, disabled: Boolean(a.disabled), ...(a.customAttributes ? { customAttributes: a.customAttributes } : {}) }]));
  const calls = [];
  const fetchImpl = async (url, init) => {
    const body = JSON.parse(init.body);
    calls.push({ url, body, headers: init.headers });
    assert.equal(init.headers.Authorization, 'Bearer tok');
    const path = url.split(`/projects/${PROJECT}/`)[1];
    const ok = payload => ({ ok: true, status: 200, json: async () => payload });
    if (path === 'accounts:lookup') {
      const found = body.email.map(e => accounts.get(e)).filter(Boolean);
      return ok(found.length ? { users: found } : {});
    }
    if (path === 'accounts') {
      if (accounts.has(body.email)) return { ok: false, status: 400, json: async () => ({ error: { message: 'EMAIL_EXISTS' } }) };
      const created = { localId: `uid-${accounts.size + 1}`, email: body.email, disabled: false };
      accounts.set(body.email, created);
      return ok({ localId: created.localId });
    }
    if (path === 'accounts:sendOobCode') return ok(body.returnOobLink ? { oobLink: 'https://enlace-de-clave' } : {});
    if (path === 'accounts:update') {
      const cuenta = [...accounts.values()].find(a => a.localId === body.localId);
      cuenta.customAttributes = body.customAttributes;
      return ok({ localId: body.localId });
    }
    throw new Error(`ruta inesperada ${path}`);
  };
  return { fetchImpl, calls, accounts };
}

const directorioCon = fake => createDirectorioCuentas({ projectId: PROJECT, getToken: async () => 'tok', fetchImpl: fake.fetchImpl });
const req = { headers: { host: 'siio.sn.premiumsecurity.ai', 'x-forwarded-proto': 'https' } };

test('interruptor: apagado salvo «on»', () => {
  assert.equal(loginDirectorioActivo({}), false);
  assert.equal(loginDirectorioActivo({ SIIO_LOGIN_DIRECTORIO: 'true' }), false);
  assert.equal(loginDirectorioActivo({ SIIO_LOGIN_DIRECTORIO: ' ON ' }), true);
});

test('asegurar crea la cuenta cuando no existe, sin clave si no se da', async () => {
  const fake = fakeIdentity();
  const cuenta = await directorioCon(fake).asegurar({ email: 'Nuevo@SeguridadNacional.co', nombre: 'Persona Nueva' });
  assert.equal(cuenta.creada, true);
  assert.equal(cuenta.email, 'nuevo@seguridadnacional.co');
  const create = fake.calls.find(c => c.url.endsWith('/accounts'));
  assert.deepEqual(create.body, { email: 'nuevo@seguridadnacional.co', emailVerified: false, displayName: 'Persona Nueva' });
});

test('asegurar reconoce la cuenta existente y no la toca', async () => {
  const fake = fakeIdentity([{ uid: 'u-katherine', email: 'directora.licitaciones@seguridadnacional.co' }]);
  const cuenta = await directorioCon(fake).asegurar({ email: 'directora.licitaciones@seguridadnacional.co', nombre: 'Katherine' });
  assert.equal(cuenta.creada, false);
  assert.equal(cuenta.uid, 'u-katherine');
  assert.equal(fake.calls.some(c => c.url.endsWith('/accounts')), false, 'no crea ni reescribe la cuenta');
});

test('correo de clave va en español y vuelve al SIIO', async () => {
  const fake = fakeIdentity();
  await directorioCon(fake).enviarCorreoDeClave('a@b.co', 'https://siio.sn.premiumsecurity.ai');
  const call = fake.calls.at(-1);
  assert.equal(call.headers['X-Firebase-Locale'], 'es');
  assert.deepEqual(call.body, { requestType: 'PASSWORD_RESET', email: 'a@b.co', continueUrl: 'https://siio.sn.premiumsecurity.ai' });
});

test('correo inválido se rechaza antes de llamar a Google', async () => {
  const fake = fakeIdentity();
  await assert.rejects(directorioCon(fake).buscar('no-es-correo'), e => e.code === 'directorio_correo_invalido');
  assert.equal(fake.calls.length, 0);
});

test('alta en el SIIO: crea la cuenta y manda el correo de clave', async () => {
  const fake = fakeIdentity();
  const result = await ensureProfileDirectoryAfterCommit({ email: 'nuevo@seguridadnacional.co', nombre: 'Nuevo', active: true, sendInvite: true, req, directorio: directorioCon(fake) });
  assert.deepEqual(result, { invited: true, accessLink: null, authWarning: null });
  assert.ok(fake.accounts.has('nuevo@seguridadnacional.co'));
});

test('alta en el SIIO de alguien que ya tiene cuenta (p. ej. de SecurityOps): la reconoce, no crea otra', async () => {
  const fake = fakeIdentity([{ uid: 'u-hector', email: 'directoroperaciones@seguridadnacional.co' }]);
  const result = await ensureProfileDirectoryAfterCommit({ email: 'directoroperaciones@seguridadnacional.co', nombre: 'Héctor', active: true, sendInvite: true, req, directorio: directorioCon(fake) });
  assert.equal(result.invited, true);
  assert.equal(fake.accounts.size, 1);
});

test('cuenta cerrada en el directorio: avisa y no manda nada', async () => {
  const fake = fakeIdentity([{ uid: 'u-x', email: 'se.fue@seguridadnacional.co', disabled: true }]);
  const result = await ensureProfileDirectoryAfterCommit({ email: 'se.fue@seguridadnacional.co', active: true, sendInvite: true, req, directorio: directorioCon(fake) });
  assert.equal(result.invited, false);
  assert.match(result.authWarning, /cerrada en el directorio/);
  assert.equal(fake.calls.some(c => c.url.endsWith('accounts:sendOobCode')), false);
});

test('perfil inactivo o sin invitación ni clave: no toca el directorio', async () => {
  const fake = fakeIdentity();
  await ensureProfileDirectoryAfterCommit({ email: 'a@b.co', active: false, sendInvite: true, req, directorio: directorioCon(fake) });
  await ensureProfileDirectoryAfterCommit({ email: 'a@b.co', active: true, sendInvite: false, req, directorio: directorioCon(fake) });
  assert.equal(fake.calls.length, 0);
});

test('si el correo no sale, entrega el enlace para compartir a mano', async () => {
  const fake = fakeIdentity();
  const original = fake.fetchImpl;
  fake.fetchImpl = async (url, init) => {
    const body = JSON.parse(init.body);
    if (url.endsWith('accounts:sendOobCode') && !body.returnOobLink) return { ok: false, status: 400, json: async () => ({ error: { message: 'QUOTA_EXCEEDED' } }) };
    return original(url, init);
  };
  const result = await ensureProfileDirectoryAfterCommit({ email: 'nuevo@seguridadnacional.co', active: true, sendInvite: true, req, directorio: directorioCon(fake) });
  assert.equal(result.invited, false);
  assert.equal(result.accessLink, 'https://enlace-de-clave');
});

test('clave escrita por el administrador: se ignora, se avisa y se manda el enlace', async () => {
  const fake = fakeIdentity();
  const result = await ensureProfileDirectoryAfterCommit({ email: 'nuevo@seguridadnacional.co', nombre: 'Nuevo', password: 'Corta123', active: true, sendInvite: false, req, directorio: directorioCon(fake) });
  const create = fake.calls.find(c => c.url.endsWith('/accounts'));
  assert.equal('password' in create.body, false, 'la cuenta se crea sin clave');
  assert.equal(result.invited, true);
  assert.match(result.authWarning, /no la escribe el administrador/);
});

const { syncProfileDirectoryMark } = await import('../server/index.js');
const marcasDe = (fake, email) => JSON.parse(fake.accounts.get(email).customAttributes || '{}');

test('marca SIIO: perfil activo comercial → siio, sin poder', async () => {
  const fake = fakeIdentity([{ uid: 'u1', email: 'comercialfisica1@seguridadnacional.co' }]);
  assert.equal(await syncProfileDirectoryMark({ email: 'comercialfisica1@seguridadnacional.co', active: true, role: 'comercial', directorio: directorioCon(fake) }), null);
  assert.deepEqual(marcasDe(fake, 'comercialfisica1@seguridadnacional.co'), { siio: true });
});

test('marca SIIO: administrador → siio y siio_poder; al bajarlo de rol pierde siio_poder', async () => {
  const fake = fakeIdentity([{ uid: 'u2', email: 'directorfisica@seguridadnacional.co' }]);
  const d = directorioCon(fake);
  await syncProfileDirectoryMark({ email: 'directorfisica@seguridadnacional.co', active: true, role: 'admin', directorio: d });
  assert.deepEqual(marcasDe(fake, 'directorfisica@seguridadnacional.co'), { siio: true, siio_poder: true });
  await syncProfileDirectoryMark({ email: 'directorfisica@seguridadnacional.co', active: true, role: 'comercial', directorio: d });
  assert.deepEqual(marcasDe(fake, 'directorfisica@seguridadnacional.co'), { siio: true });
});

test('marca SIIO: al desactivar se quita, y se respetan las marcas que no son del SIIO', async () => {
  const fake = fakeIdentity([{ uid: 'u3', email: 'x@seguridadnacional.co', customAttributes: JSON.stringify({ siio: true, siio_poder: true, otra: 'de SecurityOps' }) }]);
  await syncProfileDirectoryMark({ email: 'x@seguridadnacional.co', active: false, role: 'admin', directorio: directorioCon(fake) });
  assert.deepEqual(marcasDe(fake, 'x@seguridadnacional.co'), { otra: 'de SecurityOps' });
});

test('marca SIIO: sin cambio no escribe; sin cuenta no crea nada', async () => {
  const fake = fakeIdentity([{ uid: 'u4', email: 'y@seguridadnacional.co', customAttributes: JSON.stringify({ siio: true }) }]);
  const d = directorioCon(fake);
  await syncProfileDirectoryMark({ email: 'y@seguridadnacional.co', active: true, role: 'comercial', directorio: d });
  await syncProfileDirectoryMark({ email: 'no.existe@seguridadnacional.co', active: true, role: 'admin', directorio: d });
  assert.equal(fake.calls.some(c => c.url.endsWith('accounts:update') || c.url.endsWith('/accounts')), false);
});

test('marca SIIO: sin credencial (Vercel) se omite en silencio; otro error devuelve aviso sin bloquear', async () => {
  const sinCredencial = { sincronizarMarcaSiio: async () => { throw Object.assign(new Error('x'), { code: 'directorio_sin_credencial' }); } };
  assert.equal(await syncProfileDirectoryMark({ email: 'a@b.co', active: true, role: 'admin', directorio: sinCredencial }), null);
  const roto = { sincronizarMarcaSiio: async () => { throw Object.assign(new Error('x'), { code: 'directorio_http_500' }); } };
  assert.match(await syncProfileDirectoryMark({ email: 'a@b.co', active: true, role: 'admin', directorio: roto }), /no se pudo actualizar su marca/);
});

test('403 sin perfil lleva el código que la pantalla reconoce', async () => {
  const { readFile } = await import('node:fs/promises');
  for (const file of ['../server/index.js', '../api/[...path].js']) {
    const source = await readFile(new URL(file, import.meta.url), 'utf8');
    assert.match(source, /error\.code = 'SIIO_SIN_PERFIL'/);
    assert.match(source, /error\?\.code === 'SIIO_SIN_PERFIL'\) return res\.status\(status\)\.json\(\{ error: error\.message, code: error\.code \}\)/);
  }
});
