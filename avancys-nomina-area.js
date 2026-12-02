// Nómina por área de la Torre, en vivo desde Avancys (Juan, 2026-12-01: «si Avancys tiene la información, léala allá»).
// Reemplaza la tabla que salía del Excel de nómina cargado a mano (siio_payroll_aggregates, último mes junio de 2026).
//
// Cómo se arma, sin leer nóminas liquidadas (`hr.payslip` no tiene permiso de lectura para el usuario de integración):
//   1. Costo de personal del mes: `account.move.line` publicado en las cuentas de personal del PYG (las mismas líneas
//      `personal` de avancys-pyg.js: 5105, 5205, 7201–7204, 7301–7304, 7250), agrupado por tercero.
//   2. Cada tercero se liga a un empleado por su dirección privada (`hr.employee.address_home_id`), y el empleado a su
//      departamento. Lo que no es de un empleado (aportes a EPS, ARL, cajas, etc.) va aparte, sin repartir.
// Personas = empleados con costo en el mes.
// Desde el 2026-12-02 (Avancys dio lectura de `hr.payslip`): devengado, deducciones y neto pagado a los empleados, de
// las nóminas liquidadas del mes (NOMINA, VACACIONES y LIQUIDACION DE CONTRATO; sin PROVISIONES ni DOTACION), por el
// departamento de cada empleado. Si Avancys niega la lectura, la tabla sigue con el costo y dice por qué faltan.

import { abrirSesion, rangoDelMes } from './avancys-acceso.js';
import { configuracionDeAvancys } from './avancys-odoo-lectura.js';

export const CUENTAS_DE_PERSONAL = Object.freeze(['5105', '5205', '7201', '7202', '7203', '7204', '7301', '7302', '7303', '7304', '7250']);
export const SIN_DEPARTAMENTO = 'Sin departamento en Avancys';

export function claveDeNomina(mes) {
  return /^\d{4}-\d{2}$/.test(String(mes || '')) ? `nomina:${mes}` : null;
}

export function dominioDePersonal(mes) {
  const rango = rangoDelMes(mes);
  if (!rango) return null;
  const cuentas = CUENTAS_DE_PERSONAL.map(prefijo => ['account_id.code', '=like', `${prefijo}%`]);
  const unidas = [...Array(cuentas.length - 1).fill('|'), ...cuentas];
  return [['parent_state', '=', 'posted'], ...rango, ...unidas];
}

const LOTE = 500;
export const TIPOS_PAGADOS = Object.freeze(['NOMINA', 'VACACIONES', 'LIQUIDACION DE CONTRATO']);
const TOTALES = ['TOTAL DEVENGADO', 'TOTAL DEDUCCIONES', 'NETO A PAGAR', 'NETO A PAGAR LIQUIDACION'];

/** Lógica pura: los totales de una nómina (por nombre de línea) → devengado, deducciones y neto pagado.
 * Medido en octubre de 2026: la segunda quincena trae el devengado del MES y descuenta lo pagado en la primera, que
 * no trae «TOTAL DEVENGADO» (es un anticipo: cuenta en el neto pagado, no en el devengado). Las de vacaciones tampoco
 * lo traen: ahí el devengado es neto + deducciones. */
export function totalesDeNomina(lineas, tipo = 'NOMINA') {
  const v = nombre => lineas[nombre] || 0;
  const neto = v('NETO A PAGAR') + v('NETO A PAGAR LIQUIDACION');
  const deducciones = v('TOTAL DEDUCCIONES');
  if (lineas['TOTAL DEVENGADO'] !== undefined) return { devengado: v('TOTAL DEVENGADO'), deducciones, neto };
  if (tipo === 'VACACIONES') return { devengado: neto + deducciones, deducciones, neto };
  return { devengado: 0, deducciones: 0, neto };
}

/** Devengado, deducciones y neto del mes por departamento, desde las nóminas liquidadas. */
export async function liquidadoPorArea(ejecutar, { mes }) {
  const rango = rangoDelMes(mes);
  const [desde, hasta] = [rango[0][2], rango[1][2]];
  const nominas = (await ejecutar('hr.payslip', 'search_read', [[['accounting_date', '>=', desde], ['accounting_date', '<', hasta]]], { fields: ['id', 'employee_id', 'payslip_type_id'] }))
    .filter(n => TIPOS_PAGADOS.includes(Array.isArray(n.payslip_type_id) ? n.payslip_type_id[1] : ''));
  const empleadoDe = new Map(nominas.map(n => [n.id, n.employee_id?.[0]]));
  const tipoDe = new Map(nominas.map(n => [n.id, n.payslip_type_id[1]]));
  const porNomina = new Map();
  const ids = nominas.map(n => n.id);
  for (let i = 0; i < ids.length; i += 1000) {
    const grupos = await ejecutar('hr.payslip.line', 'read_group', [[['payslip_id', 'in', ids.slice(i, i + 1000)], ['name', 'in', TOTALES]], ['total:sum'], ['payslip_id', 'name']], { lazy: false });
    for (const g of grupos) {
      const id = g.payslip_id?.[0];
      const m = porNomina.get(id) || {};
      m[g.name] = (m[g.name] || 0) + (Number(g.total) || 0);
      porNomina.set(id, m);
    }
  }
  const empleados = [...new Set([...empleadoDe.values()].filter(Boolean))];
  const deptoDe = new Map();
  for (let i = 0; i < empleados.length; i += LOTE) {
    for (const e of await ejecutar('hr.employee', 'read', [empleados.slice(i, i + LOTE)], { fields: ['department_id'] })) {
      deptoDe.set(e.id, Array.isArray(e.department_id) ? e.department_id[1] : SIN_DEPARTAMENTO);
    }
  }
  const areas = new Map();
  for (const [id, lineas] of porNomina) {
    const empleado = empleadoDe.get(id);
    const area = deptoDe.get(empleado) || SIN_DEPARTAMENTO;
    const t = totalesDeNomina(lineas, tipoDe.get(id));
    const a = areas.get(area) || { devengado: 0, deducciones: 0, neto: 0, empleados: new Set() };
    a.devengado += t.devengado; a.deducciones += t.deducciones; a.neto += t.neto; a.empleados.add(empleado);
    areas.set(area, a);
  }
  return new Map([...areas].map(([area, a]) => [area, { devengado: Math.round(a.devengado), deducciones: Math.round(a.deducciones), neto: Math.round(a.neto), personas_pagadas: a.empleados.size }]));
}

/** Lógica pura: suma lo liquidado a las filas de costo (y agrega las áreas que solo tienen pagos). */
export function unirLiquidado(resultado, liquidado) {
  if (!liquidado) return resultado;
  const filas = resultado.areas.map(f => ({ ...f, ...(liquidado.get(f.area) || { devengado: 0, deducciones: 0, neto: 0, personas_pagadas: 0 }) }));
  for (const [area, l] of liquidado) {
    if (!filas.some(f => f.area === area)) filas.push({ area, personas: 0, costo: 0, costo_por_persona: 0, ...l });
  }
  const total = filas.reduce((s, f) => ({ devengado: s.devengado + f.devengado, deducciones: s.deducciones + f.deducciones, neto: s.neto + f.neto }), { devengado: 0, deducciones: 0, neto: 0 });
  return { ...resultado, areas: filas, total: { ...resultado.total, ...total }, liquidado: true };
}

/** Lógica pura: costo por tercero + empleados → filas por departamento. */
export function armarNominaPorArea({ porTercero, empleados }) {
  const deptoDe = new Map();
  for (const e of empleados) {
    const tercero = Array.isArray(e.address_home_id) ? e.address_home_id[0] : null;
    if (tercero && !deptoDe.has(tercero)) deptoDe.set(tercero, Array.isArray(e.department_id) ? e.department_id[1] : SIN_DEPARTAMENTO);
  }
  const areas = new Map();
  let total = 0;
  let sinEmpleado = 0;
  let terceros = 0;
  for (const fila of porTercero) {
    const costo = Number(fila.balance) || 0;
    total += costo;
    const tercero = Array.isArray(fila.partner_id) ? fila.partner_id[0] : null;
    const depto = tercero ? deptoDe.get(tercero) : undefined;
    if (depto === undefined) {
      sinEmpleado += costo;
      terceros += 1;
      continue;
    }
    const area = areas.get(depto) || { area: depto, personas: 0, costo: 0 };
    area.personas += 1;
    area.costo += costo;
    areas.set(depto, area);
  }
  const filas = [...areas.values()]
    .map(a => ({ ...a, costo: Math.round(a.costo), costo_por_persona: a.personas ? Math.round(a.costo / a.personas) : 0 }))
    .sort((a, b) => b.costo - a.costo);
  const personas = filas.reduce((s, f) => s + f.personas, 0);
  return {
    areas: filas,
    total: { personas, costo: Math.round(total) },
    sin_empleado: { costo: Math.round(sinEmpleado), terceros },
    ligado: total ? (total - sinEmpleado) / total : null,
  };
}

export async function nominaPorArea(ejecutar, { mes }) {
  const dominio = dominioDePersonal(mes);
  if (!dominio) throw Object.assign(new Error('Debe indicar el mes en formato AAAA-MM.'), { status: 400 });
  const porTercero = await ejecutar('account.move.line', 'read_group', [dominio, ['partner_id', 'balance:sum'], ['partner_id']], { lazy: false });
  const ids = [...new Set(porTercero.map(f => (Array.isArray(f.partner_id) ? f.partner_id[0] : null)).filter(Boolean))];
  const empleados = [];
  for (let i = 0; i < ids.length; i += LOTE) {
    empleados.push(...await ejecutar('hr.employee', 'search_read', [[['address_home_id', 'in', ids.slice(i, i + LOTE)]]], {
      fields: ['address_home_id', 'department_id'], context: { active_test: false },
    }));
  }
  const base = { mes, cuentas: CUENTAS_DE_PERSONAL, ...armarNominaPorArea({ porTercero, empleados }) };
  try {
    return unirLiquidado(base, await liquidadoPorArea(ejecutar, { mes }));
  } catch (error) {
    // Sin permiso de lectura de la nómina liquidada, la tabla sigue con el costo y dice por qué faltan las columnas.
    return { ...base, liquidado: false, motivo_liquidado: /AccessError|not allowed/i.test(String(error?.message)) ? 'sin_permiso' : 'error' };
  }
}

export async function medirNominaPorArea({ mes, config = configuracionDeAvancys(), fetchImpl = globalThis.fetch, ahora = () => new Date() } = {}) {
  const sesion = await abrirSesion({ config, fetchImpl, ahora });
  if (!sesion.ejecutar) return sesion.estado;
  const resultado = await nominaPorArea(sesion.ejecutar, { mes });
  return { ...resultado, configurado: true, autenticado: true, legible: true, origen: config.origen, medido_en: ahora().toISOString() };
}
