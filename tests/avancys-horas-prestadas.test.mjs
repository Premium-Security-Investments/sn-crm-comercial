import assert from 'node:assert/strict';
import test from 'node:test';
import { armarHorasPrestadas, claveDeHorasPrestadas, horasDiarias, UMBRAL_DIFERENCIA } from '../avancys-horas-prestadas.js';

test('jornada diaria de la Ley 2101: baja cada julio y es la semanal entre 6 días', () => {
  assert.equal(horasDiarias('2026-10'), 7);
  assert.equal(horasDiarias('2026-06'), 44 / 6);
  assert.equal(horasDiarias('2025-01'), 46 / 6);
  assert.equal(horasDiarias('2023-01'), 8);
});

test('diferencia por ciudad: facturadas sobre pagadas, con el cliente principal y el total', () => {
  const r = armarHorasPrestadas({
    vendidas: new Map([['PEREIRA', 1040], ['VALLEDUPAR', 7200], ['CALI', 0]]),
    pagadas: new Map([['PEREIRA', { horas: 1000, personas: 5 }], ['VALLEDUPAR', { horas: 5000, personas: 21 }], ['MEDELLIN', { horas: 300, personas: 2 }]]),
    clientes: new Map([['VALLEDUPAR', { cliente: 'JERONIMO MARTINS', horas: 7200 }], ['PEREIRA', { cliente: 'X', horas: 104 }]]),
  });
  assert.deepEqual(r.centros.map(f => f.ciudad), ['VALLEDUPAR', 'PEREIRA', 'MEDELLIN']);
  const [valledupar, pereira, medellin] = r.centros;
  assert.equal(Math.round(valledupar.diferencia * 100), 44);
  assert.equal(valledupar.participacion, 1);
  assert.equal(Math.round(pereira.diferencia * 100), 4);
  assert.equal(pereira.participacion, 0.1);
  assert.equal(medellin.diferencia, -1, 'pagadas sin facturadas: −100 %');
  assert.deepEqual([r.total.facturadas, r.total.pagadas, r.total.personas], [8240, 6300, 28]);
  assert.equal(UMBRAL_DIFERENCIA, 0.1);
});

test('sin horas pagadas no hay diferencia que afirmar', () => {
  const r = armarHorasPrestadas({ vendidas: new Map([['CALARCA', 990]]), pagadas: new Map() });
  assert.equal(r.centros[0].diferencia, null);
  assert.equal(claveDeHorasPrestadas('2026-10'), 'horas-prestadas:2026-10');
  assert.equal(claveDeHorasPrestadas('oct'), null);
});
