import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';

// La Portada no habla de un mes con media nómina (Juan, 2026-12-03: «me dice que no hay clientes que nos hacen perder
// dinero y hay mucha información incompleta»).
const result = await build({ entryPoints: [new URL('../src/siio/SiioTorreAvancys.tsx', import.meta.url).pathname], bundle: true, format: 'esm', platform: 'node', write: false, jsx: 'automatic', loader: { '.css': 'empty' }, define: { 'import.meta.env': '{}' }, logLevel: 'silent' });
const { mesPrincipal, parteDeNomina, NOMINA_COMPLETA } = await import(`data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString('base64')}`);

const mes = (m, personal, estado = 'cerrado') => ({ mes: m, ingresos: 1500, personal, otros_costos: 0, margen: 0, estado, motivo: null });
// Cifras inventadas: la mediana de los cerrados es 1.000; noviembre lleva 400 (40 %).
const meses = [mes('2026-08', -1050), mes('2026-09', -950), mes('2026-10', -1000), mes('2026-11', -400, 'parcial'), mes('2026-12', 1, 'parcial')];
const t = completa => ({ torre: { mes_cerrado: '2026-10', meses: completa ? meses.map(m => (m.mes === '2026-11' ? { ...m, personal: -900 } : m)) : meses }, realDe: m => (['2026-08', '2026-09', '2026-10', '2026-11', '2026-12'].includes(m) ? {} : null) });
const hoy = new Date('2026-12-03T16:00:00Z');

test('con la nómina de noviembre a medias, la Portada habla de octubre (el último completo)', () => {
  assert.equal(NOMINA_COMPLETA, 0.85, 'el mismo umbral del servidor (avancys-torre.js)');
  assert.equal(Math.round(parteDeNomina(meses, '2026-11') * 100), 40);
  assert.equal(mesPrincipal(t(false), hoy), '2026-10');
});

test('con la nómina completa, la Portada habla del mes anterior aunque Contabilidad no lo haya cerrado', () => {
  assert.equal(mesPrincipal(t(true), hoy), '2026-11');
});
