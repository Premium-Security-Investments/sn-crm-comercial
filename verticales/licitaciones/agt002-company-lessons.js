// Lecciones de la empresa (encargo AGT-002 del 2026-11-06; migración 189). Reglas cortas que la empresa ya aprendió en
// un proceso y que Vig-IA recibe en cada análisis y en la Mesa. Se proponen (persona, AGT-002 o Vig-IA desde un acta) y
// sólo entran al prompt cuando Juan o Katherine las aprueban (permiso `licitaciones_lecciones`). Append-only: aprobar,
// descartar y retirar agregan una versión nueva. Si la 189 todavía no corrió, la lista sale vacía y proponer o decidir responde 503.

export const AGT002_LESSON_CATEGORIES = Object.freeze({
  sede_agencia: 'Sede o agencia',
  financiero: 'Financiero',
  precio: 'Precio',
  garantias_polizas: 'Garantías y pólizas',
  personal_habilitante: 'Personal habilitante',
  documentos_vigencias: 'Documentos y vigencias',
  rup_unspsc: 'RUP y UNSPSC',
  alianzas_ut: 'Alianzas y UT',
  cronograma: 'Cronograma',
  licencias: 'Licencias',
  competencia: 'Competencia',
  estrategia: 'Estrategia',
  otro: 'Otro',
});
export const AGT002_LESSON_SOURCE_KINDS = Object.freeze(['acta', 'proceso', 'handoff', 'carga_inicial']);
export const AGT002_LESSON_STATUSES = Object.freeze(['propuesta', 'activa', 'retirada', 'descartada']);

const LIMITS = Object.freeze({ statement: 500, rationale: 1200, how_to_apply: 800, source_ref: 400, reason: 1000 });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CODE = /^L-[0-9]{2,4}$/;

function fail(message, status, code) {
  const error = new Error(message);
  error.status = status;
  error.code = code;
  return error;
}
const badRequest = message => fail(message, 400, 'AGT002_LESSON_BAD_REQUEST');

/** La 189 todavía no corrió (tabla, vista o función ausente). */
export function isLessonsMigrationMissing(error) {
  const text = `${error?.code || ''} ${error?.message || ''}`.toLowerCase();
  return text.includes('42p01') || text.includes('42883') || text.includes('pgrst202') || text.includes('pgrst205')
    || text.includes('psi_tender_lessons') || text.includes('psi_propose_tender_lesson') || text.includes('psi_decide_tender_lesson');
}

function mapRpcError(error) {
  if (isLessonsMigrationMissing(error)) {
    return fail('Las lecciones todavía no están instaladas en la base.', 503, 'AGT002_LESSONS_NOT_INSTALLED');
  }
  const sqlCode = String(error?.code || '');
  const status = sqlCode === '42501' ? 403 : sqlCode === 'P0002' ? 404 : sqlCode === '23514' ? 409 : 400;
  return fail(error?.message || 'No fue posible registrar la lección.', status, 'AGT002_LESSON_REJECTED');
}

function text(value, field, { required = false } = {}) {
  const cleaned = typeof value === 'string' ? value.trim() : '';
  if (required && !cleaned) throw badRequest(field === 'statement' ? 'Escriba la lección.' : `Falta ${field}.`);
  if (cleaned.length > LIMITS[field]) throw badRequest(`El campo ${field} supera ${LIMITS[field]} caracteres.`);
  return cleaned || null;
}

/** Normaliza una lección propuesta. */
export function parseAgt002LessonProposal(body) {
  const category = body?.category ?? 'otro';
  if (!Object.hasOwn(AGT002_LESSON_CATEGORIES, category)) throw badRequest('La categoría de la lección no es válida.');
  const sourceKind = body?.source_kind ?? 'proceso';
  if (!AGT002_LESSON_SOURCE_KINDS.includes(sourceKind)) throw badRequest('La fuente de la lección no es válida.');
  const opportunityId = body?.opportunity_id ?? null;
  if (opportunityId !== null && !UUID.test(String(opportunityId))) throw badRequest('La licitación de la lección no es válida.');
  return {
    statement: text(body?.statement, 'statement', { required: true }),
    rationale: text(body?.rationale, 'rationale'),
    how_to_apply: text(body?.how_to_apply, 'how_to_apply'),
    category,
    source_kind: sourceKind,
    source_ref: text(body?.source_ref, 'source_ref'),
    opportunity_id: opportunityId,
  };
}

/** Registra una lección en `propuesta`. `proposedByModel` marca las que redactó Vig-IA. */
export async function proposeAgt002Lesson(database, { actorId, body, proposedByModel = false }) {
  const payload = parseAgt002LessonProposal(body);
  const { data, error } = await database.rpc('psi_propose_tender_lesson', {
    p_actor_id: actorId, p_payload: payload, p_proposed_by_model: proposedByModel === true,
  });
  if (error) throw mapRpcError(error);
  return data;
}

/** Aprueba (`activa`), descarta una propuesta (`descartada`) o retira una activa (`retirada`, con motivo). */
export async function decideAgt002Lesson(database, { actorId, code, expectedVersion, status, reason = null }) {
  if (!CODE.test(String(code || ''))) throw badRequest('La lección no es válida.');
  if (!Number.isInteger(expectedVersion) || expectedVersion < 1) throw badRequest('Falta la versión de la lección.');
  if (!['activa', 'retirada', 'descartada'].includes(status)) throw badRequest('Sólo se puede aprobar, descartar o retirar una lección.');
  const cleanedReason = text(reason, 'reason');
  if (status === 'retirada' && !cleanedReason) throw badRequest('Escriba por qué se retira la lección.');
  const { data, error } = await database.rpc('psi_decide_tender_lesson', {
    p_actor_id: actorId, p_code: code, p_expected_version: expectedVersion, p_status: status, p_reason: cleanedReason,
  });
  if (error) throw mapRpcError(error);
  return data;
}

const LIST_COLUMNS = 'id,code,version,status,statement,rationale,how_to_apply,category,source_kind,source_ref,opportunity_id,'
  + 'proposed_by_model,actor_id,reason,created_at,proposed_by,proposed_at';

/** Lecciones en su versión vigente, por código. `statuses` filtra; sin la 189 devuelve []. */
export async function listAgt002Lessons(database, { statuses = AGT002_LESSON_STATUSES } = {}) {
  const { data, error } = await database
    .from('psi_tender_lessons_current')
    .select(LIST_COLUMNS)
    .in('status', [...statuses])
    .order('code', { ascending: true });
  if (error) {
    if (isLessonsMigrationMissing(error)) return [];
    throw mapRpcError(error);
  }
  return data || [];
}

// Lo que Vig-IA Licitaciones recibe (PR b): sólo las activas, en orden de código.
// 2026-12-04 (arquitectura de conocimiento, fase 1): con 31 activas (≈18.000 caracteres) el tope de 8.000 cortaba en
// silencio de L-34 en adelante, incluidas las siete aprobadas ese día. El tope sube y, si se pasa, las últimas entran
// sólo con su enunciado en vez de desaparecer; lo que no entre ni así queda en el registro. La entrega por tema llega
// con el buscador.
export const AGT002_LESSONS_PROMPT_MAX_LESSONS = 80;
export const AGT002_LESSONS_PROMPT_MAX_CHARS = 32000;

export const AGT002_LESSONS_POLICY = [
  'lecciones_de_la_empresa son reglas que la empresa aprendió en procesos anteriores y que una persona aprobó: son patrón, no prueba de cumplimiento.',
  'Tenlas en cuenta en todo el análisis o la respuesta; cuando una lección cambie lo que dices, nómbrala por su id (por ejemplo «lección L-01») junto al numeral del pliego que aplica.',
  'Nunca presentes una lección como evidencia del pliego ni como dato verificado de este proceso; si choca con el pliego o con una fuente verificada, prevalecen éstos y señala la diferencia.',
  // Piloto Fiscalía, 2026-11-11: citó la lección de «antigüedad mínima de la sede» en un pliego que no pide antigüedad.
  'Usa una lección sólo si este pliego trae el supuesto que la lección describe; si no lo trae, no la cites.',
].join(' ');

/**
 * Lecciones activas → bloque para el prompt, en orden de código. Nunca se corta una lección a medias ni se omite en
 * silencio: si las completas no caben, las últimas entran sólo con su enunciado (sin por qué ni cómo aplicar); si ni así
 * caben, se omiten y `onTrim` recibe los códigos.
 */
export function agt002LessonsForPrompt(lessons, {
  maxLessons = AGT002_LESSONS_PROMPT_MAX_LESSONS,
  maxChars = AGT002_LESSONS_PROMPT_MAX_CHARS,
  onTrim = null,
} = {}) {
  const candidates = [];
  for (const lesson of [...(Array.isArray(lessons) ? lessons : [])].sort((a, b) => String(a?.code).localeCompare(String(b?.code), 'es', { numeric: true }))) {
    if (!lesson || lesson.status !== 'activa' || !CODE.test(String(lesson.code || '')) || typeof lesson.statement !== 'string') continue;
    const compact = { id: lesson.code, categoria: AGT002_LESSON_CATEGORIES[lesson.category] || 'Otro', leccion: lesson.statement };
    const full = { ...compact };
    if (lesson.rationale) full.por_que = lesson.rationale;
    if (lesson.how_to_apply) full.como_aplicar = lesson.how_to_apply;
    candidates.push({ full, compact, fullSize: JSON.stringify(full).length + 1, compactSize: JSON.stringify(compact).length + 1 });
  }
  const kept = candidates.slice(0, maxLessons);
  const omitted = candidates.slice(maxLessons).map(item => item.full.id);
  const compacted = [];
  // Lo que ocuparían en versión corta todas las que vienen después: así una completa nunca le quita el lugar a otra.
  let restCompact = kept.reduce((sum, item) => sum + item.compactSize, 0);
  let size = 2;
  const out = [];
  for (const item of kept) {
    restCompact -= item.compactSize;
    if (size + item.fullSize + restCompact <= maxChars) {
      out.push(Object.freeze(item.full));
      size += item.fullSize;
    } else if (size + item.compactSize <= maxChars) {
      out.push(Object.freeze(item.compact));
      size += item.compactSize;
      if (item.fullSize !== item.compactSize) compacted.push(item.full.id);
    } else {
      omitted.push(item.full.id);
    }
  }
  if ((compacted.length || omitted.length) && typeof onTrim === 'function') onTrim({ compacted, omitted });
  return Object.freeze(out);
}

function warnTrim({ compacted, omitted }) {
  console.warn('agt002_lessons_trimmed', {
    event: 'agt002_lessons_trimmed', compacted: compacted.join(','), omitted: omitted.join(','),
  });
}

/** Las activas listas para el prompt. Nunca hace fallar un análisis ni la Mesa: sin tabla o con error, lista vacía. */
export async function loadAgt002LessonsForPrompt(database, options = {}) {
  try {
    return agt002LessonsForPrompt(await listAgt002Lessons(database, { statuses: ['activa'] }), { onTrim: warnTrim, ...options });
  } catch (error) {
    console.warn('agt002_lessons_unavailable', { event: 'agt002_lessons_unavailable', code: String(error?.code || 'error').slice(0, 80) });
    return Object.freeze([]);
  }
}
