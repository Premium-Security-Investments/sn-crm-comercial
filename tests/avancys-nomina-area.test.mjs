import assert from 'node:assert/strict';
import test from 'node:test';
import { armarNominaPorArea, claveDeNomina, CUENTAS_DE_PERSONAL, nominaPorArea } from '../avancys-nomina-area.js';

test('costo por tercero → departamento del empleado; lo que no es de un empleado va aparte', () => {
  const r = armarNominaPorArea({
    porTercero: [
      { partner_id: [1, 'A'], balance: 3_000_000 },
      { partner_id: [2, 'B'], balance: 2_000_000 },
      { partner_id: [3, 'C'], balance: 4_000_000 },
      { partner_id: [4, 'Sin depto'], balance: 1_000_000 },
      { partner_id: [90, 'PENSIONES'], balance: 5_000_000 },
    ],
    empleados: [
      { address_home_id: [1, 'A'], department_id: [10, 'VIGILANCIA'] },
      { address_home_id: [2, 'B'], department_id: [10, 'VIGILANCIA'] },
      { address_home_id: [3, 'C'], department_id: [11, 'CONTABILIDAD'] },
      { address_home_id: [4, 'Sin depto'], department_id: false },
    ],
  });
  assert.deepEqual(r.areas.map(a => [a.area, a.personas, a.costo, a.costo_por_persona]), [
    ['VIGILANCIA', 2, 5_000_000, 2_500_000],
    ['CONTABILIDAD', 1, 4_000_000, 4_000_000],
    ['Sin departamento en Avancys', 1, 1_000_000, 1_000_000],
  ]);
  assert.deepEqual(r.total, { personas: 4, costo: 15_000_000 });
  assert.deepEqual(r.sin_empleado, { costo: 5_000_000, terceros: 1 });
  assert.equal(Math.round(r.ligado * 100), 67);
});

test('lee solo las cuentas de personal del PYG, del mes y publicadas; empleados por lotes y también inactivos', async () => {
  const llamadas = [];
  const ejecutar = async (modelo, metodo, args, kwargs) => {
    llamadas.push({ modelo, metodo, args, kwargs });
    if (modelo === 'account.move.line') return Array.from({ length: 501 }, (_, i) => ({ partner_id: [i + 1, 'x'], balance: 1 }));
    return [];
  };
  const r = await nominaPorArea(ejecutar, { mes: '2026-10' });
  const [dominio] = llamadas[0].args;
  assert.deepEqual(dominio.slice(0, 3), [['parent_state', '=', 'posted'], ['date', '>=', '2026-10-01'], ['date', '<', '2026-11-01']]);
  assert.deepEqual(dominio.filter(Array.isArray).slice(3).map(c => c[2]), CUENTAS_DE_PERSONAL.map(c => `${c}%`));
  assert.equal(dominio.filter(c => c === '|').length, CUENTAS_DE_PERSONAL.length - 1);
  const lotes = llamadas.filter(l => l.modelo === 'hr.employee');
  assert.equal(lotes.length, 2);
  assert.equal(lotes[0].kwargs.context.active_test, false);
  assert.equal(r.sin_empleado.terceros, 501);
  await assert.rejects(nominaPorArea(ejecutar, { mes: 'octubre' }), /AAAA-MM/);
});

test('clave guardada por mes', () => {
  assert.equal(claveDeNomina('2026-10'), 'nomina:2026-10');
  assert.equal(claveDeNomina('x'), null);
});
