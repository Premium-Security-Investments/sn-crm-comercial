// ¿Estamos prestando el servicio que cobramos? Horas facturadas frente a horas pagadas en nómina, por ciudad
// (Juan, 2026-12-02: «vamos»). Pregunta 1 de la pestaña Operación de la Torre.
//
// - Horas facturadas: las líneas de vigilancia física vigentes en el mes (`horariosDeVigilancia`, el mismo horario
//   de la rentabilidad por cliente), llevadas al centro de vigilantes que paga a sus guardas.
// - Horas pagadas: de la nómina liquidada del mes (NOMINA y LIQUIDACION DE CONTRATO; sin vacaciones, que se pagan y
//   no se trabajan): días de SUELDO BASICO × la jornada diaria legal + horas extra (conceptos 101–104). Cada guarda va
//   al centro de vigilantes donde la contabilidad carga la mayor parte de su costo del mes.
//
// Medido en octubre de 2026 (handoff 2026-12-02-AGT-001-ara-comprobacion-modelo-y-supervisores.md): en las ciudades
// grandes la diferencia es de ±4 %; Manizales +11 %, Armenia +17 % y Valledupar +44 %. Una diferencia grande puede ser
// horas trabajadas y no pagadas, guardas pagados desde otro centro o servicio facturado que no se presta: lo aclara
// Operaciones. Avancys no dice a qué cliente trabaja cada guarda: por eso es por ciudad, con el cliente principal.

import { abrirSesion, centroDeCadaCiudad, ciudadDeCuentaAnalitica, horariosDeVigilancia, rangoDelMes } from './avancys-acceso.js';
import { configuracionDeAvancys } from './avancys-odoo-lectura.js';
import { dominioDePersonal } from './avancys-nomina-area.js';

export const UMBRAL_DIFERENCIA = 0.1;
const TIPOS_TRABAJADOS = ['NOMINA', 'LIQUIDACION DE CONTRATO'];
const EXTRAS = /^10[1-4] HORAS EXTRAS/;
const LOTE = 400;

export function claveDeHorasPrestadas(mes) {
  return /^\d{4}-\d{2}$/.test(String(mes || '')) ? `horas-prestadas:${mes}` : null;
}

// Jornada máxima semanal de la Ley 2101 de 2021, que baja cada julio; la diaria es la semanal entre 6 días.
export function horasDiarias(mes) {
  const m = String(mes || '');
  const semanal = m >= '2026-07' ? 42 : m >= '2025-07' ? 44 : m >= '2024-07' ? 46 : m >= '2023-07' ? 47 : 48;
  return semanal / 6;
}

const diasDelMes = mes => new Date(Date.UTC(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)), 0)).getUTCDate();

/** Lógica pura: horas facturadas y pagadas por centro → filas con la diferencia, de mayor a menor horas facturadas. */
export function armarHorasPrestadas({ vendidas, pagadas, clientes = new Map() }) {
  const centros = new Set([...vendidas.keys(), ...pagadas.keys()]);
  const filas = [...centros].map(ciudad => {
    const v = vendidas.get(ciudad) || 0;
    const p = pagadas.get(ciudad) || { horas: 0, personas: 0 };
    const principal = clientes.get(ciudad) || null;
    return {
      ciudad,
      facturadas: Math.round(v),
      pagadas: Math.round(p.horas),
      personas: p.personas,
      diferencia: p.horas ? v / p.horas - 1 : null,
      cliente_principal: principal?.cliente || null,
      participacion: principal && v ? principal.horas / v : null,
    };
  }).filter(f => f.facturadas || f.pagadas).sort((a, b) => b.facturadas - a.facturadas);
  const total = filas.reduce((s, f) => ({ facturadas: s.facturadas + f.facturadas, pagadas: s.pagadas + f.pagadas, personas: s.personas + f.personas }), { facturadas: 0, pagadas: 0, personas: 0 });
  return { centros: filas, total: { ...total, diferencia: total.pagadas ? total.facturadas / total.pagadas - 1 : null } };
}

export async function horasPrestadas(ejecutar, { mes }) {
  if (!rangoDelMes(mes)) throw Object.assign(new Error('Debe indicar el mes en formato AAAA-MM.'), { status: 400 });
  const [desde, hasta] = [rangoDelMes(mes)[0][2], rangoDelMes(mes)[1][2]];

  // 1. Centros de vigilantes y qué guarda paga cada uno (donde la contabilidad carga la mayor parte de su costo).
  const centros = (await ejecutar('account.analytic.account', 'search_read', [[['name', 'ilike', 'VIGILANTES']]], { fields: ['name'], context: { active_test: false } }))
    .map(c => ({ id: c.id, ciudad: ciudadDeCuentaAnalitica(c.name) })).filter(c => c.ciudad);
  const ciudadDe = new Map(centros.map(c => [c.id, c.ciudad]));
  const ciudades = new Set(centros.map(c => c.ciudad));
  const porTercero = await ejecutar('account.move.line', 'read_group', [[...dominioDePersonal(mes), ['analytic_account_id', 'in', centros.map(c => c.id)]], ['balance:sum'], ['partner_id', 'analytic_account_id']], { lazy: false });
  const costo = new Map();
  for (const f of porTercero) {
    const tercero = f.partner_id?.[0]; const ciudad = ciudadDe.get(f.analytic_account_id?.[0]);
    if (!tercero || !ciudad) continue;
    const m = costo.get(tercero) || {}; m[ciudad] = (m[ciudad] || 0) + (Number(f.balance) || 0); costo.set(tercero, m);
  }
  const terceros = [...costo.keys()];
  const centroDelEmpleado = new Map();
  for (let i = 0; i < terceros.length; i += LOTE) {
    for (const e of await ejecutar('hr.employee', 'search_read', [[['address_home_id', 'in', terceros.slice(i, i + LOTE)]]], { fields: ['id', 'address_home_id'], context: { active_test: false } })) {
      const m = costo.get(e.address_home_id?.[0]) || {};
      const ciudad = Object.entries(m).sort((a, b) => b[1] - a[1])[0]?.[0];
      if (ciudad) centroDelEmpleado.set(e.id, ciudad);
    }
  }

  // 2. Horas pagadas: días de sueldo × jornada diaria + horas extra, de la nómina liquidada del mes.
  const empleados = [...centroDelEmpleado.keys()];
  const nominas = [];
  for (let i = 0; i < empleados.length; i += LOTE) {
    nominas.push(...(await ejecutar('hr.payslip', 'search_read', [[['employee_id', 'in', empleados.slice(i, i + LOTE)], ['accounting_date', '>=', desde], ['accounting_date', '<', hasta]]], { fields: ['id', 'employee_id', 'payslip_type_id'] }))
      .filter(n => TIPOS_TRABAJADOS.includes(Array.isArray(n.payslip_type_id) ? n.payslip_type_id[1] : '')));
  }
  const empleadoDe = new Map(nominas.map(n => [n.id, n.employee_id?.[0]]));
  const jornada = horasDiarias(mes);
  const pagadas = new Map();
  const conHoras = new Map();
  const ids = nominas.map(n => n.id);
  for (let i = 0; i < ids.length; i += 1000) {
    const grupos = await ejecutar('hr.payslip.line', 'read_group', [[['payslip_id', 'in', ids.slice(i, i + 1000)], '|', ['name', '=', 'SUELDO BASICO'], ['name', 'like', 'HORAS EXTRAS']], ['qty:sum', 'value_overtime:sum'], ['payslip_id', 'name']], { lazy: false });
    for (const g of grupos) {
      const empleado = empleadoDe.get(g.payslip_id?.[0]); const ciudad = centroDelEmpleado.get(empleado);
      if (!ciudad) continue;
      const horas = g.name === 'SUELDO BASICO' ? (Number(g.qty) || 0) * jornada : EXTRAS.test(g.name) ? Number(g.value_overtime) || 0 : 0;
      if (!horas) continue;
      const p = pagadas.get(ciudad) || { horas: 0, personas: 0 };
      p.horas += horas;
      const vistos = conHoras.get(ciudad) || new Set();
      if (!vistos.has(empleado)) { vistos.add(empleado); p.personas += 1; }
      conHoras.set(ciudad, vistos);
      pagadas.set(ciudad, p);
    }
  }

  // 3. Horas facturadas por el centro que paga a los guardas de cada ciudad, y el cliente principal de cada centro.
  const horario = await horariosDeVigilancia(ejecutar, { diasDelMes: diasDelMes(mes), mes });
  const mapa = await centroDeCadaCiudad(ejecutar);
  // Solo cuentan los centros con guardas pagados en el mes; una ciudad con centro pero sin nómina propia (Calarcá y
  // Circasia en octubre) va al centro que paga a sus guardas, como en la rentabilidad por cliente.
  const conNomina = new Set([...pagadas].filter(([, p]) => p.horas > 0).map(([ciudad]) => ciudad));
  const centroDeLinea = l => (conNomina.has(l.ciudad) ? l.ciudad : conNomina.has(mapa.get(l.ciudad)) ? mapa.get(l.ciudad) : null);
  const vendidas = new Map();
  const porCliente = new Map();
  let sinCentro = 0;
  for (const l of horario.lineas) {
    const ciudad = centroDeLinea(l);
    if (!ciudad) { sinCentro += l.horas; continue; }
    vendidas.set(ciudad, (vendidas.get(ciudad) || 0) + l.horas);
    const m = porCliente.get(ciudad) || new Map();
    m.set(l.cliente, (m.get(l.cliente) || 0) + l.horas);
    porCliente.set(ciudad, m);
  }
  const clientes = new Map([...porCliente].map(([ciudad, m]) => {
    const [cliente, horas] = [...m].sort((a, b) => b[1] - a[1])[0];
    return [ciudad, { cliente: String(cliente).replace(/^\s*\[[^\]]*\]\s*/, ''), horas }];
  }));
  return { mes, jornada_diaria: jornada, umbral: UMBRAL_DIFERENCIA, sin_centro: Math.round(sinCentro), ...armarHorasPrestadas({ vendidas, pagadas, clientes }) };
}

export async function medirHorasPrestadas({ mes, config = configuracionDeAvancys(), fetchImpl = globalThis.fetch, ahora = () => new Date() } = {}) {
  const sesion = await abrirSesion({ config, fetchImpl, ahora });
  if (!sesion.ejecutar) return sesion.estado;
  const resultado = await horasPrestadas(sesion.ejecutar, { mes });
  return { ...resultado, configurado: true, autenticado: true, legible: true, origen: config.origen, medido_en: ahora().toISOString() };
}
