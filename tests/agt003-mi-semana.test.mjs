// AGT-003 — Mi semana (Juan, 2026-12-04): la agenda en grilla y la lectura de Outlook por permiso de aplicación.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { armarSemana, bogotaMinutes, lunesDe } from '../src/vigia/mi-semana.js';
import { citaDeGraph, configuracionDeOutlook, crearLectorOutlook } from '../outlook-calendario.js';
import { tenderCalendario } from '../verticales/licitaciones/tender-calendario.js';
import { miDiaClave } from '../verticales/licitaciones/tender-mi-dia.js';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
// Viernes 4 de diciembre de 2026, 10:50 a. m. en Bogotá.
const NOW = new Date('2026-12-04T15:50:00Z');
const op = (id, at, extra = {}) => ({ id, company_name: `Cliente ${id}.`, stage_name: 'Sustentación', next_action_at: at, ...extra });

test('la semana va de lunes a domingo en hora de Bogotá', () => {
  assert.equal(lunesDe('2026-12-04'), '2026-11-30');
  assert.equal(lunesDe('2026-11-30'), '2026-11-30');
  assert.equal(lunesDe('2026-12-06'), '2026-11-30', 'el domingo cierra la semana, no abre otra');
  assert.equal(bogotaMinutes('2026-12-04T15:50:00Z'), 10 * 60 + 50);
  const s = armarSemana([], { now: NOW });
  assert.equal(s.lunes, '2026-11-30');
  assert.equal(s.domingo, '2026-12-06');
  assert.equal(s.dias.find(d => d.esHoy).dia, '2026-12-04');
});

test('cada gestión cae en su día y su hora; la vencida se marca; la de semanas anteriores se cuenta aparte', () => {
  const s = armarSemana([
    op('a', '2026-12-04T19:00:00Z'), // vie 2 p. m.
    op('b', '2026-12-01T14:30:00Z'), // mar 9:30 a. m., ya pasó
    op('c', '2026-11-20T15:00:00Z'), // semana anterior
    op('d', '2026-12-10T15:00:00Z'), // semana siguiente
    op('e', null),
  ], { now: NOW });
  const viernes = s.dias.find(d => d.dia === '2026-12-04');
  assert.equal(viernes.eventos[0].inicio, 14 * 60);
  assert.equal(viernes.eventos[0].titulo, 'Cliente a', 'sin el punto final del nombre');
  assert.equal(viernes.eventos[0].href, '#/detail/a');
  const martes = s.dias.find(d => d.dia === '2026-12-01');
  assert.equal(martes.eventos[0].vencida, true);
  assert.equal(s.vencidasAntes, 1);
  assert.equal(s.total, 2);
});

test('medianoche es una fecha sin hora: va arriba, como asunto del día', () => {
  const s = armarSemana([op('m', '2026-12-02T05:00:00Z')], { now: NOW });
  const miercoles = s.dias.find(d => d.dia === '2026-12-02');
  assert.equal(miercoles.eventos.length, 0);
  assert.equal(miercoles.todoElDia[0].id, 'm');
});

test('los bloques que se cruzan se reparten en columnas, como Outlook', () => {
  const s = armarSemana([op('x', '2026-12-03T15:00:00Z'), op('y', '2026-12-03T15:30:00Z'), op('z', '2026-12-03T17:00:00Z')], { now: NOW });
  const [x, y, z] = s.dias.find(d => d.dia === '2026-12-03').eventos;
  assert.deepEqual([x.col, x.cols, y.col, y.cols], [0, 2, 1, 2]);
  assert.deepEqual([z.col, z.cols], [0, 1], 'la de las 12 ya no se cruza con nada');
});

test('las citas de Outlook usan su duración y las de todo el día van arriba; los contratos también', () => {
  const s = armarSemana([], {
    now: NOW,
    outlook: [
      { id: '1', titulo: 'Coomeva', inicio: '2026-12-04T15:00:00Z', fin: '2026-12-04T16:30:00Z' },
      { id: '2', titulo: 'Festivo', inicio: '2026-12-08T05:00:00Z', fin: '2026-12-09T05:00:00Z', todoElDia: true },
      { id: '3', titulo: 'Temprano', inicio: '2026-12-01T11:00:00Z', fin: '2026-12-01T12:00:00Z' },
    ],
    contratos: [{ id: '900', cliente: 'Frontier', fecha_fin: '2026-12-05' }],
  });
  const coomeva = s.dias.find(d => d.dia === '2026-12-04').eventos[0];
  assert.deepEqual([coomeva.tipo, coomeva.inicio, coomeva.fin], ['outlook', 10 * 60, 11 * 60 + 30]);
  assert.equal(s.dias.find(d => d.dia === '2026-12-05').todoElDia[0].titulo, 'Vence el contrato de Frontier');
  assert.equal(s.desde, 6 * 60, 'la grilla se abre para mostrar la cita de las 6 a. m.');
  assert.equal(s.total, 0, 'el conteo de gestiones no incluye Outlook ni contratos');
});

test('Graph: lo privado sale como «Ocupado» y las horas en UTC quedan con Z', () => {
  const c = citaDeGraph({ id: 'A', subject: 'Médico', sensitivity: 'private', start: { dateTime: '2026-12-04T15:00:00.0000000', timeZone: 'UTC' }, end: { dateTime: '2026-12-04T16:00:00.0000000', timeZone: 'UTC' }, location: { displayName: 'Clínica' } });
  assert.equal(c.titulo, 'Ocupado');
  assert.equal(c.detalle, '');
  assert.equal(c.inicio, '2026-12-04T15:00:00.000Z');
  assert.equal(new Date(c.inicio).toISOString(), '2026-12-04T15:00:00.000Z');
});

test('sin las tres variables no hay lector; con ellas pide el token de aplicación y lee el calendarView', async () => {
  assert.equal(configuracionDeOutlook({ MS_CALENDAR_TENANT_ID: 't', MS_CALENDAR_CLIENT_ID: 'c' }), null);
  assert.equal(crearLectorOutlook({ entorno: {} }), null);
  const llamadas = [];
  const fetchImpl = async (url, opciones) => {
    llamadas.push({ url: String(url), opciones });
    if (String(url).includes('/oauth2/v2.0/token')) return new Response(JSON.stringify({ access_token: 'tok', expires_in: 3600 }), { status: 200 });
    return new Response(JSON.stringify({ value: [
      { id: '1', subject: 'Visita', start: { dateTime: '2026-12-04T15:00:00.0000000' }, end: { dateTime: '2026-12-04T16:00:00.0000000' }, showAs: 'busy' },
      { id: '2', subject: 'Libre', start: { dateTime: '2026-12-04T17:00:00.0000000' }, end: { dateTime: '2026-12-04T18:00:00.0000000' }, showAs: 'free' },
      { id: '3', subject: 'Cancelada', isCancelled: true, start: { dateTime: '2026-12-04T19:00:00.0000000' }, end: { dateTime: '2026-12-04T20:00:00.0000000' } },
    ] }), { status: 200 });
  };
  const lector = crearLectorOutlook({ entorno: { MS_CALENDAR_TENANT_ID: 't', MS_CALENDAR_CLIENT_ID: 'c', MS_CALENDAR_CLIENT_SECRET: 's' }, fetchImpl });
  const citas = await lector.citas({ correo: 'comercial@ejemplo.co', desde: '2026-11-30T05:00:00.000Z', hasta: '2026-12-07T05:00:00.000Z' });
  assert.deepEqual(citas.map(c => c.titulo), ['Visita'], 'sin las libres ni las canceladas');
  assert.match(llamadas[0].opciones.body.toString(), /grant_type=client_credentials/);
  assert.match(llamadas[1].url, /\/users\/comercial%40ejemplo\.co\/calendarView\?startDateTime=/);
  await lector.citas({ correo: 'x@ejemplo.co', desde: 'a', hasta: 'b' });
  assert.equal(llamadas.filter(l => l.url.includes('/token')).length, 1, 'el token se reutiliza');
});

test('la ruta existe en los dos backends, exige el módulo y sólo dirección ve el calendario de otro', () => {
  const server = read('../server/index.js');
  assert.equal(server, read('../api/[...path].js'));
  assert.match(server, /'GET \/api\/agt003\/mi-semana\/outlook': \['opportunities'/);
  const ruta = server.slice(server.indexOf("app.get('/api/agt003/mi-semana/outlook'"));
  assert.match(ruta.slice(0, 2500), /veTodaLaCarteraComercial\(currentProfile\)/);
  assert.match(ruta.slice(0, 2500), /conectado: false/);
});

test('Mi día ofrece la vista Semana con la grilla', () => {
  const main = read('../src/main.tsx');
  assert.match(main, /<MiSemana filas=\{tendersOnly \? \[\] : weekGridRows\} now=\{now\} licitaciones=\{seesTenders\} crm=\{!tendersOnly\} \/>/);
  assert.doesNotMatch(main, /\{!tendersOnly && <div className="my-day-vista"/, 'quien sólo trabaja licitaciones también tiene la Semana');
  assert.match(main, /aria-pressed=\{vista === 'semana'\}/);
});

test('licitaciones: observar y presentar son tareas; lo demás es de la entidad; sin ventana de días; hecho y cierre contradicho', () => {
  const processes = [
    { opportunity_id: 'L1', entity: 'Rama Judicial - Dirección Seccional de Administración Judicial de Pereira', offer_status: 'en_preparacion', deadlines: [
      { kind: 'OBSERVATIONS', value: '2026-12-02T16:00:00-05:00', label: 'Observaciones al pliego definitivo' },
      { kind: 'SUBMISSION', value: '2026-12-15T10:00:00-05:00', label: 'Cierre' },
      { kind: 'ANSWERS', value: '2026-12-04', label: 'Respuesta a observaciones' },
      { kind: 'EVALUATION_OBSERVATIONS', value: '2026-12-20T17:00:00-05:00', label: 'Observaciones al informe' },
      { kind: 'ADDENDA', value: '2026-12-05T09:00:00-05:00', label: 'Adenda', certainty: 'CONTRADICTED' },
    ] },
    { opportunity_id: 'L2', entity: 'Terminal', offer_status: 'presentada', deadlines: [
      { kind: 'SUBMISSION', value: '2026-12-03T10:00:00-05:00', label: 'Cierre' },
      { kind: 'SUBMISSION', value: '2026-12-01T10:00:00-05:00', label: 'Cierre', certainty: 'CONTRADICTED' },
    ] },
  ];
  const hechos = [{ item_key: miDiaClave('L1', 'OBSERVATIONS', '2026-12-02T16:00:00-05:00') }];
  const items = tenderCalendario({ processes, hechos });
  const textos = items.map(i => `${i.proceso}|${i.tipo}|${i.texto}|${i.day}`);
  assert.deepEqual(textos, [
    'Rama Judicial · Seccional Pereira|accion|Radicar observaciones al definitivo|2026-12-02',
    'Rama Judicial · Seccional Pereira|entidad|Respuesta a observaciones|2026-12-04',
    'Rama Judicial · Seccional Pereira|accion|Presentar la oferta (cierre)|2026-12-15',
  ], 'sin el informe (no presentada), sin la adenda contradicha y sin los cierres de la ya presentada');
  assert.equal(items[0].hecho, true);
  assert.equal(items[0].tiene_hora, true);

  const s = armarSemana([], { now: NOW, licitaciones: items });
  const miercoles = s.dias.find(d => d.dia === '2026-12-02').eventos[0];
  assert.deepEqual([miercoles.tipo, miercoles.inicio, miercoles.fin, miercoles.hecho], ['licitacion', 16 * 60, 17 * 60, true]);
  assert.equal(miercoles.titulo, 'Rama Judicial · Seccional Pereira');
  assert.equal(miercoles.detalle, 'Radicar observaciones al definitivo · hecho');
  assert.equal(miercoles.href, '#/detail/L1');
  const viernes = s.dias.find(d => d.dia === '2026-12-04').todoElDia[0];
  assert.deepEqual([viernes.tipo, viernes.titulo, viernes.detalle], ['entidad', 'Rama Judicial · Seccional Pereira', 'Respuesta a observaciones']);
  assert.equal(s.plazos, 2);
  assert.equal(armarSemana([], { now: NOW, lunes: '2026-12-14', licitaciones: items }).plazos, 1, 'la semana siguiente trae el cierre');
});

test('el servidor entrega todos los plazos en /api/tender-mi-dia sin cambiar el resto de Mi día de licitaciones', () => {
  const server = read('../server/index.js');
  assert.match(server, /calendario: tenderCalendario\(\{ processes, hechos: hechos \|\| \[\] \}\),\n    \.\.\.buildTenderMiDia\(/);
});

test('sin Outlook conectado la Semana no muestra aviso ni lo pone en la leyenda (Juan, 2026-12-04)', () => {
  const vista = read('../src/vigia/MiSemana.tsx');
  assert.doesNotMatch(vista, /outlook\.motivo/);
  assert.match(vista, /\{outlook\?\.conectado && <><i className="es-outlook" \/> Outlook<\/>\}/);
});
