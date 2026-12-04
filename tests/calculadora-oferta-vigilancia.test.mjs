// Calculadora de la oferta económica de vigilancia (fase 1, E2): con la prima de la Entidad reproduce su presupuesto a
// ±$100 (Barranquilla LP-001-2026). Sólo cifras públicas de la Entidad: nunca el valor de nuestra oferta.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import {
  calcularOferta, clasificarServicio, proyectarSmlmv, redondear, tarifaMes, verificarContraEntidad,
} from '../verticales/licitaciones/calculadora-oferta-vigilancia.js';

const BAQ = JSON.parse(readFileSync(new URL('./fixtures/calculadora-oferta-baq-lp001-2026.json', import.meta.url), 'utf8'));
const SMLMV = proyectarSmlmv(BAQ.smlmv_2026, { desde: 2026, hasta: 2028, incremento: BAQ.incremento });

test('el SMLMV se proyecta en pesos enteros, como la Entidad (L-44)', () => {
  assert.deepEqual({ ...SMLMV }, { 2026: 1750905, 2027: 1834948, 2028: 1923026 });
});

test('Barranquilla 2026: con la prima de la Entidad reproduce el presupuesto a ±$100', () => {
  const resultado = calcularOferta({ periodos: BAQ.periodos, smlmv: SMLMV, primas: BAQ.prima_entidad });
  const verificacion = verificarContraEntidad(resultado, { total: BAQ.presupuesto_oficial });
  assert.equal(verificacion.cuadra, true, JSON.stringify(verificacion.diferencias));
  assert.equal(resultado.total - BAQ.presupuesto_oficial, -75, 'la diferencia medida el 3-dic');
  assert.equal(resultado.periodos.length, 11);
});

test('el total es lineal en la prima: menos prima, menos total, en proporción', () => {
  const total = prima => calcularOferta({ periodos: BAQ.periodos, smlmv: SMLMV, primas: prima }).total;
  const conEntidad = total(BAQ.prima_entidad);
  const sinPrima = total(0);
  const mitad = total(BAQ.prima_entidad / 2);
  assert.ok(sinPrima < mitad && mitad < conEntidad);
  assert.ok(Math.abs(mitad - (sinPrima + conEntidad) / 2) <= 1000, 'sólo el redondeo por casilla separa de la línea');
});

test('el SMLMV con centavos se rechaza antes de calcular (error del 3-dic)', () => {
  const conCentavos = { 2026: 1750905, 2027: 1834948.44, 2028: 1923025.97 };
  assert.throws(() => calcularOferta({ periodos: BAQ.periodos, smlmv: conCentavos, primas: BAQ.prima_entidad }), /SMLMV/);
});

test('si la lectura del pliego está mal, no cuadra', () => {
  const malLeido = BAQ.periodos.map(p => ({ ...p, factor: 10.21 }));
  const resultado = calcularOferta({ periodos: malLeido, smlmv: SMLMV, primas: BAQ.prima_entidad });
  const verificacion = verificarContraEntidad(resultado, { total: BAQ.presupuesto_oficial });
  assert.equal(verificacion.cuadra, false);
});

test('techos por período: se comparan uno a uno', () => {
  const resultado = calcularOferta({ periodos: BAQ.periodos, smlmv: SMLMV, primas: BAQ.prima_entidad });
  const techos = resultado.periodos.map(p => p.total + 30);
  assert.equal(verificarContraEntidad(resultado, { total: resultado.total, techos_por_periodo: techos }).cuadra, true);
  techos[3] += 500;
  const mal = verificarContraEntidad(resultado, { total: resultado.total, techos_por_periodo: techos });
  assert.equal(mal.cuadra, false);
  assert.equal(mal.diferencias.find(d => Math.abs(d.diferencia) > 100).concepto, resultado.periodos[3].titulo);
});

test('clasifica las descripciones del formato', () => {
  assert.deepEqual({ ...clasificarServicio('SERVICIOS 24 HORAS x 30 DIAS CON ARMA') }, { horas: 24, variable: 1, dias_mes: 30, jornada: 24, con_arma: true });
  assert.deepEqual({ ...clasificarServicio('SERVICIOS 24 HORAS CON ARMA DE LUNES A VIERNES SIN FESTIVO') }, { horas: 24, variable: 1, dias_mes: 20, jornada: 24, con_arma: true });
  assert.deepEqual({ ...clasificarServicio('SERVICIOS 12 HORAS DIURNAS LUNES A VIERNES SIN INCLUIR FESTIVOS - SIN ARMA') }, { horas: 12, variable: 0.4759, dias_mes: 20, jornada: 13, con_arma: false });
  assert.deepEqual({ ...clasificarServicio('SERVICIOS 9 HORAS NOCTURNAS SÁBADOS, DOMINGOS Y FESTIVOS - CON ARMA') }, { horas: 9, variable: 0.5241, dias_mes: 10, jornada: 11, con_arma: true });
  assert.equal(clasificarServicio('SERVICIO DE VIGILANCIA'), null, 'sin horas no adivina');
});

test('primas por horas y redondeo del pliego', () => {
  const servicio = clasificarServicio('SERVICIOS 12 HORAS DIURNAS LUNES A VIERNES SIN INCLUIR FESTIVOS - CON ARMA');
  const fija = tarifaMes(servicio, { smlmv: 1750905, factor: 10.21, primas: 2000 });
  const porHoras = tarifaMes(servicio, { smlmv: 1750905, factor: 10.21, primas: { 24: 4500, otras: 2000 } });
  assert.equal(fija, porHoras);
  assert.equal(redondear(10.5), 11);
  assert.equal(redondear(10.49), 10);
  assert.throws(() => tarifaMes(servicio, { smlmv: 1750905, factor: 10.21, primas: { 24: 4500 } }), /prima de 12 horas/);
});
