// Nómina por área de la Torre, en vivo desde Avancys (Juan, 2026-12-01: «si Avancys tiene la información, léala allá»).
// Reemplaza la tabla que salía del Excel de nómina cargado a mano (siio_payroll_aggregates, último mes junio de 2026).
//
// Cómo se arma, sin leer nóminas liquidadas (`hr.payslip` no tiene permiso de lectura para el usuario de integración):
//   1. Costo de personal del mes: `account.move.line` publicado en las cuentas de personal del PYG (las mismas líneas
//      `personal` de avancys-pyg.js: 5105, 5205, 7201–7204, 7301–7304, 7250), agrupado por tercero.
//   2. Cada tercero se liga a un empleado por su dirección privada (`hr.employee.address_home_id`), y el empleado a su
//      departamento. Lo que no es de un empleado (aportes a EPS, ARL, cajas, etc.) va aparte, sin repartir.
// Personas = empleados con costo en el mes. Sin deducciones ni neto: eso vive en la nómina liquidada.

import { abrirSesion, rangoDelMes } from './avancys-acceso.js';
import { configuracionDeAvancys } from './avancys-odoo-lectura.js';

export const CUENTAS_DE_PERSONAL = Object.freeze(['5105', '5205', '7201', '7202', '7203', '7204', '7301', '7302', '7303', '7304', '7250']);
export const SIN_DEPARTAMENTO = 'Sin departamento en Avancys';

export function claveDeNomina(mes) {
  return /^\d{4}-\d{2}$/.test(String(mes || '')) ? `nomina:${mes}` : null;
}

function dominioDePersonal(mes) {
  const rango = rangoDelMes(mes);
  if (!rango) return null;
  const cuentas = CUENTAS_DE_PERSONAL.map(prefijo => ['account_id.code', '=like', `${prefijo}%`]);
  const unidas = [...Array(cuentas.length - 1).fill('|'), ...cuentas];
  return [['parent_state', '=', 'posted'], ...rango, ...unidas];
}

const LOTE = 500;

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
  return { mes, cuentas: CUENTAS_DE_PERSONAL, ...armarNominaPorArea({ porTercero, empleados }) };
}

export async function medirNominaPorArea({ mes, config = configuracionDeAvancys(), fetchImpl = globalThis.fetch, ahora = () => new Date() } = {}) {
  const sesion = await abrirSesion({ config, fetchImpl, ahora });
  if (!sesion.ejecutar) return sesion.estado;
  const resultado = await nominaPorArea(sesion.ejecutar, { mes });
  return { ...resultado, configurado: true, autenticado: true, legible: true, origen: config.origen, medido_en: ahora().toISOString() };
}
