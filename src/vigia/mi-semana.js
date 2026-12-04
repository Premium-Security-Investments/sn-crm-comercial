// AGT-003 — Mi semana (Juan, 2026-12-04): la agenda del comercial en una grilla de semana, como la ve en Outlook.
//
// Primera entrega: sólo lo que ya tiene el CRM. Cada oportunidad abierta con «próxima gestión» es un bloque a su
// hora; los contratos de clientes que vencen esa semana van arriba como asunto de todo el día. Las citas de Outlook
// llegan después, cuando un administrador de Microsoft 365 conceda el permiso de lectura de calendarios: el modelo
// ya recibe «otros» eventos con la misma forma para no rehacer la grilla.

import { addBogotaDays, bogotaDay } from './opportunity-decision-rules.js';

const BOGOTA_TIME = new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Bogota', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

/** Minutos desde la medianoche de Bogotá. */
export function bogotaMinutes(value) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const [h, m] = BOGOTA_TIME.format(date).split(':').map(Number);
  return h * 60 + m;
}

/** Lunes de la semana (Bogotá) que contiene el día dado. */
export function lunesDe(day) {
  const weekday = new Date(`${day}T12:00:00Z`).getUTCDay(); // 0 = domingo
  return addBogotaDays(day, weekday === 0 ? -6 : 1 - weekday);
}

const DURACION = 60; // el CRM no guarda duración: cada gestión ocupa una hora en la grilla.
export const HORA_INICIO = 7 * 60;
export const HORA_FIN = 19 * 60;

/**
 * Arma la semana.
 * @param {object[]} oportunidades abiertas del comercial (ya filtradas: comerciales, vigentes, no terminales)
 * @param {{ now?: Date, lunes?: string, contratos?: object[], outlook?: { id: string, titulo: string, inicio: string, fin: string, todoElDia?: boolean, detalle?: string }[] }} opciones
 */
export function armarSemana(oportunidades, { now = new Date(), lunes, contratos = [], outlook = [], licitaciones = [] } = {}) {
  const hoy = bogotaDay(now);
  const inicio = lunes || lunesDe(hoy);
  const dias = Array.from({ length: 7 }, (_, i) => {
    const dia = addBogotaDays(inicio, i);
    return { dia, esHoy: dia === hoy, pasado: dia < hoy, eventos: [], todoElDia: [] };
  });
  const porDia = new Map(dias.map(d => [d.dia, d]));
  let vencidasAntes = 0;
  let desde = HORA_INICIO;
  let hasta = HORA_FIN;

  for (const o of oportunidades) {
    if (!o.next_action_at) continue;
    const dia = bogotaDay(o.next_action_at);
    if (!dia) continue;
    const vencida = new Date(o.next_action_at).getTime() < now.getTime() && dia < hoy;
    if (dia < inicio) { if (dia < hoy) vencidasAntes += 1; continue; }
    const destino = porDia.get(dia);
    if (!destino) continue;
    const minuto = bogotaMinutes(o.next_action_at);
    const evento = {
      id: o.id,
      tipo: 'gestion',
      titulo: String(o.company_name || 'Sin nombre').replace(/\.$/, ''),
      detalle: o.stage_name || '',
      href: `#/detail/${o.id}`,
      inicio: minuto,
      fin: minuto + DURACION,
      vencida,
    };
    // Medianoche exacta es una fecha sin hora (datos viejos): va arriba, como asunto del día.
    if (minuto === 0) { destino.todoElDia.push({ ...evento, inicio: null, fin: null }); continue; }
    destino.eventos.push(evento);
    desde = Math.min(desde, Math.floor(minuto / 60) * 60);
    hasta = Math.max(hasta, Math.min(24 * 60, Math.ceil((minuto + DURACION) / 60) * 60));
  }

  // Citas de Outlook: la hora y la duración son las de la cita; las de todo el día van arriba.
  for (const cita of outlook) {
    const dia = bogotaDay(cita.inicio);
    const destino = dia && porDia.get(dia);
    if (!destino) continue;
    const base = { id: `outlook-${cita.id}`, tipo: 'outlook', titulo: cita.titulo || 'Ocupado', detalle: cita.detalle || '', href: null, vencida: false };
    if (cita.todoElDia) { destino.todoElDia.push({ ...base, inicio: null, fin: null }); continue; }
    const minuto = bogotaMinutes(cita.inicio);
    // Si termina otro día, el bloque llega hasta la medianoche.
    const finMinuto = bogotaDay(cita.fin) === dia ? bogotaMinutes(cita.fin) : 24 * 60;
    const fin = Math.max(minuto + 15, finMinuto);
    destino.eventos.push({ ...base, inicio: minuto, fin });
    desde = Math.min(desde, Math.floor(minuto / 60) * 60);
    hasta = Math.max(hasta, Math.min(24 * 60, Math.ceil(fin / 60) * 60));
  }

  // Plazos de licitaciones (2026-12-04): la tarea de la persona (observar, presentar, manifestar) o la fecha que publica
  // la entidad. Con hora, un bloque de una hora que empieza a la hora del plazo (cabe el proceso y la tarea); sin hora,
  // arriba del día.
  const DURACION_PLAZO = 60;
  for (const p of licitaciones) {
    const destino = porDia.get(p.day);
    if (!destino) continue;
    const base = {
      id: `licitacion-${p.key}`,
      tipo: p.tipo === 'accion' ? 'licitacion' : 'entidad',
      titulo: p.proceso,
      detalle: [p.texto, p.por_confirmar ? 'por confirmar en SECOP' : '', p.hecho ? 'hecho' : ''].filter(Boolean).join(' · '),
      href: p.opportunity_id ? `#/detail/${p.opportunity_id}` : null,
      vencida: false,
      hecho: Boolean(p.hecho),
    };
    const minuto = p.tiene_hora ? bogotaMinutes(p.value) : null;
    if (minuto === null || minuto === 0) { destino.todoElDia.push({ ...base, inicio: null, fin: null }); continue; }
    destino.eventos.push({ ...base, inicio: minuto, fin: minuto + DURACION_PLAZO });
    desde = Math.min(desde, Math.floor(minuto / 60) * 60);
    hasta = Math.max(hasta, Math.min(24 * 60, Math.ceil((minuto + DURACION_PLAZO) / 60) * 60));
  }

  for (const c of contratos) {
    const destino = porDia.get(String(c.fecha_fin || '').slice(0, 10));
    if (!destino) continue;
    destino.todoElDia.push({ id: `contrato-${c.id}`, tipo: 'contrato', titulo: `Vence el contrato de ${c.cliente}`, detalle: '', href: c.href || null, inicio: null, fin: null, vencida: false });
  }

  for (const d of dias) {
    d.eventos.sort((a, b) => a.inicio - b.inicio || a.titulo.localeCompare(b.titulo));
    columnas(d.eventos);
  }
  const total = dias.reduce((n, d) => n + [...d.eventos, ...d.todoElDia].filter(e => e.tipo === 'gestion').length, 0);
  const plazos = dias.reduce((n, d) => n + [...d.eventos, ...d.todoElDia].filter(e => e.tipo === 'licitacion' || e.tipo === 'entidad').length, 0);
  return { lunes: inicio, domingo: addBogotaDays(inicio, 6), hoy, dias, desde, hasta, vencidasAntes, total, plazos };
}

/** Reparte los bloques que se cruzan en columnas, como Outlook: cada uno recibe `col` y `cols`. */
function columnas(eventos) {
  let grupo = [];
  let finGrupo = -1;
  const cerrar = () => {
    const finales = [];
    for (const e of grupo) {
      let col = finales.findIndex(fin => fin <= e.inicio);
      if (col === -1) { col = finales.length; finales.push(e.fin); } else finales[col] = e.fin;
      e.col = col;
    }
    for (const e of grupo) e.cols = finales.length;
    grupo = [];
  };
  for (const e of eventos) {
    if (grupo.length && e.inicio >= finGrupo) { cerrar(); finGrupo = -1; }
    grupo.push(e);
    finGrupo = Math.max(finGrupo, e.fin);
  }
  if (grupo.length) cerrar();
}
