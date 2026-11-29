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

test('rol con mayúsculas o espacios sigue siendo administrador', () => {
  assert.equal(decidirSesionDirectorio({ claims: { siio: true }, role: ' Admin ' }).codigo, 'SIIO_REQUIERE_2FA');
});

const fuentes = async () => Promise.all(['../server/index.js', '../api/[...path].js'].map(async f => [f, await (await import('node:fs/promises')).readFile(new URL(f, import.meta.url), 'utf8')]));

test('⚠️ con el interruptor encendido, una sesión vieja de Supabase se rechaza (no hay puerta de atrás sin código)', async () => {
  for (const [f, source] of await fuentes()) {
    const rama = source.slice(source.indexOf('  } else {\n    // (1) Con el cambio definitivo encendido'), source.indexOf('await database.auth.getUser(token)'));
    assert.match(rama, /if \(loginDirectorioActivo\(process\.env\)\) \{[\s\S]*error\.code = 'SIIO_ENTRAR_DE_NUEVO'/, `${f}: falta el rechazo`);
  }
});

test('⚠️ la marca se revisa ANTES de consultar el perfil (no revela si existe un perfil con ese correo)', async () => {
  for (const [f, source] of await fuentes()) {
    const marca = source.indexOf("if (directorioClaims?.siio !== true) {");
    const consulta = source.indexOf("const profileQuery = database.from('psi_sales_profiles')");
    assert.ok(marca > 0 && consulta > marca, `${f}: la revisión de la marca debe ir antes de la consulta`);
  }
});

test('los 403 de acceso y de código, y el 401 de «vuelva a entrar», llevan su código a la pantalla', async () => {
  for (const [f, source] of await fuentes()) {
    assert.match(source, /error\?\.code === 'SIIO_SIN_PERFIL' \|\| error\?\.code === 'SIIO_REQUIERE_2FA' \|\| error\?\.code === 'SIIO_ENTRAR_DE_NUEVO'\) return res\.status\(status\)\.json\(\{ error: error\.message, code: error\.code \}\)/, f);
  }
});

test('constancia de la activación del código: sin sesión válida responde 204 y no registra nada', async () => {
  const { default: app } = await import('../server/index.js');
  const server = app.listen(0); await new Promise(r => server.once('listening', r));
  const avisos = []; const info = console.info; console.info = (...a) => avisos.push(a);
  try {
    const base = `http://127.0.0.1:${server.address().port}`;
    for (const headers of [{}, { Authorization: 'Bearer basura' }]) {
      const r = await fetch(`${base}/api/acceso/codigo-activado`, { method: 'POST', headers });
      assert.equal(r.status, 204);
    }
    assert.equal(avisos.filter(a => a[0] === 'siio_codigo_activado').length, 0);
  } finally { console.info = info; server.close(); }
});
