import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { decidirSesionDirectorio } from '../verticales/acceso/sesion-firebase.js';

const conCodigo = { firebase: { sign_in_second_factor: 'totp' } };

test('sin la marca `siio` de SecurityOps no hay acceso, aunque exista perfil del SIIO', () => {
  for (const claims of [null, {}, { siio: 'true' }, { siio: 1 }, { siio_poder: true }]) {
    assert.deepEqual(decidirSesionDirectorio({ claims, role: 'comercial' }), { permitir: false, codigo: 'SIIO_SIN_PERFIL' });
  }
});

test('con la marca, un comercial entra sin código', () => {
  assert.deepEqual(decidirSesionDirectorio({ claims: { siio: true }, role: 'comercial' }), { permitir: true });
});

test('⚠️ administrador del SIIO sin código: se le exige (por rol o por `siio_poder`)', () => {
  assert.equal(decidirSesionDirectorio({ claims: { siio: true }, role: 'admin' }).codigo, 'SIIO_REQUIERE_2FA');
  assert.equal(decidirSesionDirectorio({ claims: { siio: true, siio_poder: true }, role: 'comercial' }).codigo, 'SIIO_REQUIERE_2FA');
  assert.equal(decidirSesionDirectorio({ claims: { siio: true, firebase: { sign_in_second_factor: 'phone' } }, role: 'admin' }).codigo, 'SIIO_REQUIERE_2FA');
});

test('administrador del SIIO que entró con el código de la aplicación: entra', () => {
  assert.deepEqual(decidirSesionDirectorio({ claims: { siio: true, siio_poder: true, ...conCodigo }, role: 'admin' }), { permitir: true });
});

test('el SIIO ya no crea cuentas ni pone marcas: no queda código que llame a la administración del directorio', async () => {
  for (const file of ['../server/index.js', '../api/[...path].js']) {
    const source = await readFile(new URL(file, import.meta.url), 'utf8');
    for (const prohibido of ['createDirectorioCuentas', 'syncProfileDirectoryMark', 'ensureProfileDirectoryAfterCommit', 'sincronizarMarcaSiio', 'accounts:update', 'setCustomUserClaims']) {
      assert.equal(source.includes(prohibido), false, `${file} todavía contiene ${prohibido}`);
    }
    assert.match(source, /decidirSesionDirectorio\(\{ claims: directorioClaims, role: profile\.role \}\)/);
  }
});

test('modo directorio: guardar un perfil solo avisa a quién pedirle el acceso', async () => {
  process.env.NEXT_PUBLIC_SUPABASE_URL ||= 'https://tyfzjqzcpgwcjnxozaaf.supabase.co';
  process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'test-service-key';
  process.env.CRM_SKIP_LISTEN = '1';
  const { ensureProfileAuthAfterCommit } = await import('../server/index.js');
  const anterior = process.env.SIIO_LOGIN_DIRECTORIO;
  process.env.SIIO_LOGIN_DIRECTORIO = 'on';
  try {
    const r = await ensureProfileAuthAfterCommit(null, { email: 'nuevo@seguridadnacional.co', password: 'x', active: true, sendInvite: true });
    assert.equal(r.invited, false);
    assert.match(r.authWarning, /Accesos al SIIO/);
  } finally {
    if (anterior === undefined) delete process.env.SIIO_LOGIN_DIRECTORIO; else process.env.SIIO_LOGIN_DIRECTORIO = anterior;
  }
});
