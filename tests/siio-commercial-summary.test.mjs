import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';
import { buildCommercialSummary, cleanEntityName, loadCommercialSummary } from '../verticales/gerencial/siio-commercial-summary.js';

process.env.NEXT_PUBLIC_SUPABASE_URL ||= 'http://127.0.0.1:1';
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'test-service-key';
process.env.VERCEL = '1';

async function loadModule(relativePath) {
  const result = await build({ entryPoints: [new URL(relativePath, import.meta.url).pathname], bundle: true, format: 'esm', platform: 'node', write: false });
  return import(`data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString('base64')}`);
}

const now = new Date('2026-10-11T15:00:00Z');
const stages = [
  { code: 'prospecto', name: 'Prospecto', stage_order: 1, close_probability: 0.1, is_terminal: false },
  { code: 'envio_oferta', name: 'Envío de Oferta', stage_order: 2, close_probability: 0.25, is_terminal: false },
  { code: 'negociacion', name: 'Negociación', stage_order: 4, close_probability: 0.7, is_terminal: false },
  { code: 'aprobado', name: 'Aprobado', stage_order: 5, close_probability: 1, is_terminal: true },
  { code: 'descartado', name: 'Descartado', stage_order: 6, close_probability: 0, is_terminal: true },
];
const opp = (id, fields) => ({ id, owner_id: 'u1', company_name: `Cliente ${id}`, service_type_code: 'seguridad_fisica', created_at: '2026-01-05T00:00:00Z', updated_at: '2026-10-01T00:00:00Z', last_interaction_at: '2026-10-05T00:00:00Z', approved_at: null, deleted_at: null, archived_at: null, tender_offer_status: null, ...fields });
const fixture = {
  stages,
  profiles: [{ id: 'u1', full_name: 'Comercial Uno' }],
  goals: Array.from({ length: 12 }, (_, index) => ({ period_month: `2026-${String(index + 1).padStart(2, '0')}-01`, sales_budget: 100, service_type_code: 'seguridad_fisica' })),
  opportunities: [
    opp('w1', { stage_code: 'aprobado', offer_value: 300, quote_date: '2026-02-10' }),
    opp('w2', { stage_code: 'aprobado', offer_value: 540, quote_date: '2026-06-01' }),
    opp('w3', { stage_code: 'aprobado', offer_value: 50, quote_date: '2026-10-02' }),
    opp('d1', { stage_code: 'aprobado', offer_value: 999, quote_date: '2026-03-01', deleted_at: '2026-04-01' }),
    opp('o1', { stage_code: 'envio_oferta', offer_value: 400, last_interaction_at: '2026-08-01T00:00:00Z' }),
    opp('o2', { stage_code: 'negociacion', offer_value: 100 }),
    opp('o3', { stage_code: 'prospecto', offer_value: 0, last_interaction_at: null, updated_at: '2026-05-01T00:00:00Z' }),
    opp('t1', { service_type_code: 'licitacion_publica', stage_code: 'prospecto', offer_value: 5000 }),
    opp('t2', { service_type_code: 'licitacion_publica', stage_code: 'prospecto', offer_value: 9000, tender_offer_status: 'en_preparacion' }),
    opp('t3', { service_type_code: 'licitacion_publica', stage_code: 'prospecto', offer_value: 7000, tender_offer_status: 'cerrada_no_go' }),
    opp('t4', { service_type_code: 'licitacion_publica', stage_code: 'prospecto', offer_value: 8000 }),
    opp('t5', { service_type_code: 'licitacion_publica', stage_code: 'descartado', offer_value: 1 }),
    opp('t6', { service_type_code: 'licitacion_publica', stage_code: 'prospecto', offer_value: 2000 }),
  ],
  tenders: [
    { converted_opportunity_id: 't1', entity: 'Gobernación A', value: 5000, deadline_at: '2026-10-13T22:00:00Z' },
    { converted_opportunity_id: 't2', entity: 'Instituto B', value: 9000, deadline_at: '2026-10-07T22:00:00Z' },
    { converted_opportunity_id: 't3', entity: 'Alcaldía C', value: 7000, deadline_at: '2026-10-20T22:00:00Z' },
    { converted_opportunity_id: 't4', entity: 'Fiscalía D', value: 8000, deadline_at: '2026-12-20T22:00:00Z' },
    { converted_opportunity_id: 't6', entity: 'Rama E', value: 2000, deadline_at: '2026-10-25T22:00:00Z' },
  ],
  decisions: [
    { opportunity_id: 't2', decision: 'go', decided_at: '2026-09-01' },
    { opportunity_id: 't6', decision: 'go', decided_at: '2026-09-01' },
    { opportunity_id: 't6', decision: 'no_go', decided_at: '2026-09-20' },
  ],
};

// Caso real: DANE (archivada el 2026-10-12) y Fondo Único de TIC (archivada el 2026-10-18) seguían
// saliendo en "Requiere atención" y en las recomendaciones de Vig-IA. Pasaban todos los filtros
// —no borradas, etapa no terminal, oferta en preparación, sin no_go— porque nadie miraba archived_at.
test('una oportunidad archivada desaparece del embudo y de lo que pide atención', () => {
  const archivadas = {
    ...fixture,
    opportunities: [
      ...fixture.opportunities,
      opp('a1', { stage_code: 'negociacion', offer_value: 777, archived_at: '2026-10-12T16:31:00Z' }),
      opp('a2', { service_type_code: 'licitacion_publica', stage_code: 'prospecto', offer_value: 22215, tender_offer_status: 'en_preparacion', archived_at: '2026-10-18T01:58:00Z' }),
    ],
    tenders: [...fixture.tenders, { converted_opportunity_id: 'a2', entity: 'DANE', value: 22215, deadline_at: '2026-10-06T22:00:00Z' }],
  };
  const base = buildCommercialSummary(fixture, { now });
  const summary = buildCommercialSummary(archivadas, { now });
  assert.equal(summary.pipeline.open_count, base.pipeline.open_count, 'la archivada no entra al embudo');
  assert.equal(summary.pipeline.weighted_monthly_value, base.pipeline.weighted_monthly_value);
  assert.equal(summary.tenders.calendar.some(row => row.entity === 'DANE'), false, 'la licitación archivada no pide atención');
  assert.equal(summary.tenders.open_count, base.tenders.open_count);
  assert.equal(summary.tenders.overdue_status, base.tenders.overdue_status, 'no suma un cierre vencido que ya se decidió');
  assert.equal(summary.pipeline.stale_large.some(row => row.id === 'a1'), false);
});

// Archivar no borra una venta que ya ocurrió.
test('una venta aprobada y archivada sigue contando en el acumulado', () => {
  const conArchivada = {
    ...fixture,
    opportunities: [...fixture.opportunities, opp('w4', { stage_code: 'aprobado', offer_value: 120, quote_date: '2026-05-10', archived_at: '2026-10-01T00:00:00Z' })],
  };
  assert.equal(buildCommercialSummary(conArchivada, { now }).sales.ytd_monthly_value, 840 + 120);
});

test('ventas por mes de cotización frente a la meta de los meses cerrados', () => {
  const summary = buildCommercialSummary(fixture, { now });
  assert.equal(summary.sales.closed_months, 9);
  assert.equal(summary.sales.ytd_monthly_value, 840, 'excluye octubre (abierto) y oportunidades borradas');
  assert.equal(summary.sales.ytd_goal, 900);
  assert.ok(Math.abs(summary.sales.ytd_attainment - 840 / 900) < 1e-9);
  assert.equal(summary.sales.year_monthly_value, 890);
});

test('pipeline ponderado, cobertura y oportunidades quietas', () => {
  const { pipeline } = buildCommercialSummary(fixture, { now });
  assert.equal(pipeline.open_count, 3, 'las licitaciones no cuentan en el pipeline comercial');
  assert.equal(pipeline.weighted_monthly_value, 400 * 0.25 + 100 * 0.7);
  assert.equal(pipeline.remaining_goal, 1200 - 890);
  assert.ok(Math.abs(pipeline.coverage_of_remaining_goal - 170 / 310) < 1e-9);
  assert.equal(pipeline.stale_count, 2);
  assert.equal(pipeline.without_value_count, 1);
  assert.deepEqual(pipeline.stale_large.map(item => [item.company_name, item.days_without_activity, item.owner_name]), [['Cliente o1', 71, 'Comercial Uno']]);
});

// Caso real (2026-11-14): un proceso automático toca la fecha de modificación de todas las oportunidades, y los leads
// que nadie había gestionado nunca parecían al día. La actividad es la última interacción, o la creación si no hay.
test('¿el forecast está al día?: por comercial, y la fecha de modificación no cuenta como gestión', () => {
  const summary = buildCommercialSummary({
    ...fixture,
    profiles: [...fixture.profiles, { id: 'u2', full_name: 'Comercial Dos' }],
    opportunities: [
      ...fixture.opportunities,
      opp('n1', { owner_id: 'u2', stage_code: 'prospecto', offer_value: 30, last_interaction_at: null, created_at: '2026-06-01T00:00:00Z', updated_at: '2026-10-10T00:00:00Z' }),
      opp('n2', { owner_id: 'u2', stage_code: 'envio_oferta', offer_value: 20, last_interaction_at: null, created_at: '2026-10-01T00:00:00Z', updated_at: '2026-10-10T00:00:00Z' }),
      opp('n3', { owner_id: null, stage_code: 'prospecto', offer_value: 5, last_interaction_at: '2026-07-01T00:00:00Z' }),
    ],
  }, { now });
  const porComercial = Object.fromEntries(summary.pipeline.by_owner.map(row => [row.owner_name ?? 'sin comercial', [row.open, row.stale, row.monthly_value, row.stale_monthly_value]]));
  assert.deepEqual(porComercial, {
    'Comercial Uno': [3, 2, 500, 400],
    'Comercial Dos': [2, 1, 50, 30],
    'sin comercial': [1, 1, 5, 5],
  });
  assert.deepEqual(summary.pipeline.by_owner.map(row => row.stale), [2, 1, 1], 'primero quien tiene más leads sin gestión');
  assert.equal(summary.pipeline.by_owner.reduce((total, row) => total + row.open, 0), summary.pipeline.open_count);
  assert.equal(summary.pipeline.by_owner.reduce((total, row) => total + row.stale, 0), summary.pipeline.stale_count);
});

test('licitaciones: sólo procesos vivos, con decisión pendiente o cierre vencido', () => {
  const { tenders } = buildCommercialSummary(fixture, { now });
  assert.deepEqual(tenders.calendar.map(item => item.entity), ['Instituto B', 'Gobernación A', 'Fiscalía D'], 'excluye cerradas, descartadas y las que terminaron en no_go');
  const byEntity = Object.fromEntries(tenders.calendar.map(item => [item.entity, item]));
  assert.equal(byEntity['Gobernación A'].attention, 'requiere_decision');
  assert.equal(byEntity['Gobernación A'].days_to_deadline, 2, 'del 11 al 13 de octubre en Colombia: 2 días de calendario (antes el redondeo hacia arriba daba 3)');
  assert.equal(byEntity['Instituto B'].attention, 'cierre_vencido_sin_actualizar');
  assert.equal(byEntity['Fiscalía D'].attention, null, 'fuera de la ventana de 15 días');
  assert.equal(tenders.total_value, 22000);
  assert.equal(tenders.award_rate, null);
});

test('la lectura comercial cita sus cifras', async () => {
  const { commercialReadings } = await loadModule('../src/siio/commercialSummary.ts');
  const readings = commercialReadings(buildCommercialSummary(fixture, { now }));
  assert.ok(readings.some(text => /enero a septiembre/.test(text) && /93%/.test(text)), readings.join('\n'));
  assert.ok(readings.some(text => /1 licitación cierra en los próximos 15 días/.test(text) && /Gobernación A/.test(text)), readings.join('\n'));
  assert.ok(readings.some(text => /Instituto B: la fecha de cierre ya pasó/.test(text)), readings.join('\n'));
});

test('el cargador consulta sólo lectura y arma el resumen', async () => {
  const tables = [];
  const database = {
    from: table => {
      tables.push(table);
      const rows = { psi_sales_opportunities: fixture.opportunities.filter(item => !item.deleted_at), psi_sales_pipeline_stages: stages, psi_sales_goals: fixture.goals, psi_public_tenders: fixture.tenders, psi_tender_go_no_go_decisions: fixture.decisions, psi_sales_profiles: fixture.profiles }[table];
      const chain = { select: () => chain, is: () => chain, limit: () => chain, gte: () => chain, lte: () => chain, not: () => chain, then: resolve => resolve({ data: rows, error: null }) };
      return chain;
    },
  };
  const summary = await loadCommercialSummary(database, { now });
  assert.equal(summary.tenders.open_count, 3);
  assert.deepEqual([...new Set(tables)].sort(), ['psi_public_tenders', 'psi_sales_goals', 'psi_sales_opportunities', 'psi_sales_pipeline_stages', 'psi_sales_profiles', 'psi_tender_go_no_go_decisions']);
});

test('mismos permisos de lectura que el resto de la Torre gerencial', async () => {
  const { requireSiioEndpointAccess } = await import('../server/index.js');
  const profile = role => ({ id: `${role}-profile`, role, active: true, identity_type: 'human', areas: [], permissions: ['modulo_siio_gerencial'] });
  for (const role of ['admin', 'gerencia', 'consulta']) assert.equal(requireSiioEndpointAccess(profile(role), 'GET /api/siio/commercial-summary'), true);
  assert.throws(() => requireSiioEndpointAccess(profile('junta'), 'GET /api/siio/commercial-summary'), error => error?.status === 403);
  assert.throws(() => requireSiioEndpointAccess(profile('comercial'), 'GET /api/siio/commercial-summary'), error => error?.status === 403);
});

test('los nombres de entidad llegan sin asteriscos de SECOP', () => {
  assert.equal(cleanEntityName('GOBERNACIÓN DE RISARALDA**'), 'GOBERNACIÓN DE RISARALDA');
  assert.equal(cleanEntityName('  MUNICIPIO  DE PEREIRA '), 'MUNICIPIO DE PEREIRA');
  assert.equal(cleanEntityName(null), '');
  assert.equal(cleanEntityName('Rama Judicial \u0096 Dirección Seccional de Barranquilla'), 'Rama Judicial – Dirección Seccional de Barranquilla');
});

test('la Torre se lee por decisiones: la frase del mes, lo que requiere decisión y las pestañas', async () => {
  const { readFileSync } = await import('node:fs');
  const view = readFileSync(new URL('../src/siio/SiioExecutiveView.tsx', import.meta.url), 'utf8');
  const pestanas = view.indexOf('role="tablist"');
  const pulso = view.indexOf('<SiioPortada');
  const comercial = view.indexOf('<SiioPestanaComercial');
  assert.ok(pestanas > 0 && pestanas < pulso && pulso < comercial, 'orden: pestañas y la Portada como primera pantalla');
  assert.match(view, /'fuentes', 'Fuentes y detalle'/, 'el Excel por periodo, sus alertas y los detalles quedan en la pestaña Fuentes y detalle');
  assert.doesNotMatch(view, /SiioKeyFigures|SiioTrendCharts|SiioEstaSemana/, 'las cifras clave, las gráficas y la franja semanal del Excel salen de la Torre (Fase 4, PR 5)');
  assert.match(view, /<details className="siio-plegado">/, 'el detalle va en plegados del kit');
  assert.equal((view.match(/api<T>\(path\)/g) || []).length, 1, 'la vista carga cada fuente una sola vez y la comparte');
});


test('un cierre guardado como fecha sola se muestra en esa fecha, no el día anterior', async () => {
  const { closingDateLabel } = await loadModule('../src/siio/commercialSummary.ts');
  assert.match(closingDateLabel('2026-12-02T00:00:00Z'), /^2\D+dic/);
  assert.match(closingDateLabel('2026-11-24T14:00:00Z'), /^24\D+nov/);
  assert.match(closingDateLabel('2026-11-25T02:00:00Z'), /^24\D+nov/, 'una hora real se lee en hora de Colombia');
});

test('días hasta el cierre: de calendario en Colombia; una fecha sola es esa fecha (2026-12-02)', async () => {
  const { diasHastaCierre } = await import('../verticales/gerencial/siio-commercial-summary.js');
  const manana = new Date('2026-12-03T13:00:00Z'); // 8:00 a. m. en Colombia
  assert.equal(diasHastaCierre('2026-12-03T15:00:00Z', manana), 0, 'cierra hoy a las 10 a. m.: «hoy», no «1 día»');
  assert.equal(diasHastaCierre('2026-12-04T15:00:00Z', manana), 1);
  assert.equal(diasHastaCierre('2026-12-03T00:00:00Z', manana), 0, 'fecha sola: el 3 de diciembre');
  const noche = new Date('2026-12-03T03:00:00Z'); // 10:00 p. m. del 2 en Colombia
  assert.equal(diasHastaCierre('2026-12-03T15:00:00Z', noche), 1, 'de noche en Colombia, el cierre de mañana sigue a 1 día');
  assert.equal(diasHastaCierre('2026-12-01T22:00:00Z', manana), -2);
  assert.equal(diasHastaCierre(null, manana), null);
});
