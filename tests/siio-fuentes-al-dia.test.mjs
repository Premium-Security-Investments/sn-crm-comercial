import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';

async function loadModule(relativePath) {
  const result = await build({ entryPoints: [new URL(relativePath, import.meta.url).pathname], bundle: true, format: 'esm', platform: 'node', write: false });
  return import(`data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString('base64')}`);
}

const { deudaSinRegistrar, diaEnQueCierra, diasDesdeFinDeMes, fuentesAlDia } = await loadModule('../src/siio/fuentesAlDia.ts');
const hoy = new Date('2026-11-14T15:00:00Z');
const mes = (m, estado = 'cerrado', motivo = null, impuestos = 0) => ({ mes: m, estado, motivo, totales: { impuestos } });
const torre = {
  meses: [{ mes: '2026-08' }, { mes: '2026-09' }, { mes: '2026-10' }, { mes: '2026-11' }],
  bloqueo_contable: null,
  pyg: [mes('2026-08'), mes('2026-09'), mes('2026-10', 'parcial', 'Contabilidad todavía está registrando el mes'), mes('2026-11', 'parcial', 'Mes en curso')],
  programaciones_avancys: 0,
  cartera: { consignaciones_sin_identificar: { saldo: 12e6, partidas: 7 } },
};

test('cada atraso con su responsable y sus días; lo más viejo y grave primero', () => {
  const filas = fuentesAlDia({ hoy, torre, excelHasta: '2026-08', forecast: { abiertas: 20, sin_gestion: 14, dias: 30 }, historico: { falta: 'septiembre–diciembre de 2025', hasta: '2026-08' } });
  assert.deepEqual(filas.map(fila => fila.clave), ['bloqueo', 'forecast', 'renta', 'consignaciones', 'programacion', 'historico']);
  const [bloqueo, forecast] = filas;
  // Agosto lo cerró Finanzas con su Excel; septiembre y octubre son de Avancys y nadie los bloqueó.
  assert.deepEqual(bloqueo.ficha, { valor: '45 días', unidad: 'sin cierre' });
  assert.equal(bloqueo.prioridad, 'alta');
  assert.equal(bloqueo.detalle, 'ningún mes está bloqueado: septiembre lleva 45 días; octubre, 14');
  assert.equal(bloqueo.responsable, 'Contabilidad');
  assert.deepEqual(forecast.ficha, { valor: '70 %', unidad: 'sin gestión' });
  assert.equal(forecast.prioridad, 'alta');
  assert.deepEqual(filas.find(fila => fila.clave === 'historico').ficha, { valor: '4 meses', unidad: 'por cargar' });
  assert.deepEqual(filas.find(fila => fila.clave === 'consignaciones').ficha, { valor: '$12 M', unidad: 'sin aplicar' });
});

test('lo que está al día no aparece, y lo que no se pudo leer no se afirma', () => {
  const alDia = {
    ...torre,
    bloqueo_contable: '2026-10-31',
    pyg: [mes('2026-08', 'cerrado', null, -5e6), mes('2026-09', 'cerrado', null, -5e6)],
    programaciones_avancys: null,
    cartera: null,
  };
  assert.deepEqual(fuentesAlDia({ hoy, torre: alDia, excelHasta: '2026-08', forecast: { abiertas: 10, sin_gestion: 0, dias: 30 }, historico: { falta: null } }), []);
  assert.deepEqual(fuentesAlDia({ hoy, torre: null, excelHasta: null, forecast: null, historico: null }), []);
});

test('la nómina incompleta de un mes pasado es un atraso de Nómina con días', () => {
  const conNomina = { ...torre, pyg: [mes('2026-09'), mes('2026-10', 'parcial', 'La nómina del mes no está completa en la contabilidad')], programaciones_avancys: null, cartera: null };
  const nomina = fuentesAlDia({ hoy, torre: conNomina, excelHasta: '2026-08', forecast: null, historico: null }).find(fila => fila.clave === 'nomina:2026-10');
  assert.equal(nomina.responsable, 'Nómina');
  assert.deepEqual(nomina.ficha, { valor: '14 días', unidad: 'incompleta' });
  assert.equal(nomina.que, 'Nómina de octubre');
});

test('con bloqueo parcial se dice hasta dónde está bloqueado', () => {
  const parcial = fuentesAlDia({ hoy, torre: { ...torre, bloqueo_contable: '2026-09-30' }, excelHasta: '2026-08', forecast: null, historico: null }).find(fila => fila.clave === 'bloqueo');
  assert.equal(parcial.detalle, 'bloqueado hasta el 2026-09-30; octubre lleva 14 días');
  assert.equal(parcial.prioridad, 'media');
});

test('un solo conteo de días para la Portada, Resultados y Fuentes', async () => {
  const { readFileSync } = await import('node:fs');
  assert.equal(diasDesdeFinDeMes('2026-09', hoy), 45);
  assert.equal(diasDesdeFinDeMes('2026-10', hoy), 14);
  const torre = readFileSync(new URL('../src/siio/SiioTorreAvancys.tsx', import.meta.url), 'utf8');
  assert.ok((torre.match(/diasDesdeFinDeMes\(/g) || []).length >= 3, 'la alerta de bloqueo, la nota de Resultados y el chip de cierre usan el mismo conteo');
  assert.doesNotMatch(torre, /finDeMes = /);
});

test('créditos: la deuda que no está como obligación en Avancys es atraso de Tesorería, salvo lo que dejó en Parámetros', () => {
  const pendiente = [
    { tercero: 'BANCO DEMO UNO', contable: 900e6, registrado: 0, diferencia: 900e6 },
    { tercero: 'BANCO DOS S.A.', contable: 3000e6, registrado: 2800e6, diferencia: 200e6 },
  ];
  const conCreditos = { ...torre, creditos: { sin_registrar: pendiente } };
  const fila = fuentesAlDia({ hoy, torre: conCreditos, excelHasta: '2026-08', forecast: null, historico: null }).find(f => f.clave === 'creditos');
  assert.deepEqual(fila.ficha, { valor: '$1.100 M', unidad: 'sin registrar' });
  assert.equal(fila.responsable, 'Tesorería');
  assert.equal(fila.detalle, 'en la contabilidad y no como obligación: BANCO DEMO UNO $900 M, BANCO DOS S.A. $200 M');
  // Lo escrito a mano en Parámetros cubre su banco aunque se escriba distinto (sin «banco», minúsculas, tildes).
  assert.deepEqual(deudaSinRegistrar(pendiente, [{ banco: 'Demo Uno' }]).map(f => f.tercero), ['BANCO DOS S.A.']);
  assert.deepEqual(deudaSinRegistrar(pendiente, [{ banco: 'demo uno' }, { banco: 'Dós' }]), []);
  assert.deepEqual(deudaSinRegistrar(pendiente, [{ banco: '' }]).length, 2);
  const cubiertos = fuentesAlDia({ hoy, torre: conCreditos, excelHasta: '2026-08', forecast: null, historico: null, creditosManuales: [{ banco: 'Demo Uno' }, { banco: 'Dos' }] });
  assert.equal(cubiertos.some(f => f.clave === 'creditos'), false);
});

test('el día en que un mes sin bloqueo entra como cerrado: fin de mes + 30 días (regla de avancys-torre.js)', () => {
  assert.equal(diaEnQueCierra('2026-10'), '2026-11-30');
  assert.equal(diaEnQueCierra('2026-11'), '2026-12-30');
  assert.equal(diaEnQueCierra('2027-01'), '2027-03-02');
});

test('créditos sin permiso de lectura en Avancys: se dice y responde el administrador de Avancys (2026-12-01)', () => {
  const error = "odoo.exceptions.AccessError: You are not allowed to access 'Obligacion Financiera' (account.loan) records.";
  const filas = fuentesAlDia({ hoy, torre: { ...torre, creditos: { error } }, excelHasta: '2026-08', forecast: null, historico: null });
  const fila = filas.find(f => f.clave === 'creditos-lectura');
  assert.equal(fila.responsable, 'Administrador de Avancys');
  assert.equal(fila.prioridad, 'alta');
  assert.match(fila.detalle, /perdió ese permiso/);
  assert.doesNotMatch(fila.detalle, /AccessError/);
  const otro = fuentesAlDia({ hoy, torre: { ...torre, creditos: { error: 'timeout' } }, excelHasta: '2026-08', forecast: null, historico: null }).find(f => f.clave === 'creditos-lectura');
  assert.equal(otro.responsable, 'Innovación');
  assert.equal(fuentesAlDia({ hoy, torre, excelHasta: '2026-08', forecast: null, historico: null }).some(f => f.clave === 'creditos-lectura'), false);
});
