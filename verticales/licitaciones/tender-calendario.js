// Los plazos de las licitaciones en la vista Semana de Mi día (Juan, 2026-12-04): «la idea del calendario era para que
// a Katherine le aparezcan las licitaciones: el día que tiene para observar, para radicar, y que todo le aparezca ahí».
//
// Es la misma regla de Mi día de licitaciones (tender-mi-dia.js), pero sin ventana de días, para poder ir de semana en
// semana: lo que hace la persona (observar, presentar, manifestar interés) es una tarea; lo demás del cronograma lo
// publica la entidad. Un cierre contradicho entre fuentes sale «por confirmar en SECOP»; otra fecha contradicha, no.
// Módulo puro.

import { accionDe, miDiaClave, nombreCorto } from './tender-mi-dia.js';
import { tenderSemanaDia, tenderSemanaTieneHora } from './tender-semana.js';

export function tenderCalendario({ processes = [], hechos = [] } = {}) {
  const hechas = new Set((hechos || []).map(row => row.item_key));
  const items = [];
  for (const process of processes || []) {
    const proceso = nombreCorto(process.entity) || process.ref || 'Licitación';
    const presentada = process.offer_status === 'presentada';
    const vistos = new Set();
    for (const deadline of process.deadlines || []) {
      const day = tenderSemanaDia(deadline?.value);
      if (!day) continue;
      const accion = accionDe(deadline);
      const contradicha = deadline.certainty === 'CONTRADICTED';
      if (contradicha && deadline.kind !== 'SUBMISSION') continue;
      if (accion?.actividad === 'presentar' && presentada) continue;
      if (deadline.kind === 'EVALUATION_OBSERVATIONS' && !presentada) continue;
      const key = miDiaClave(process.opportunity_id, deadline.kind, deadline.value);
      if (vistos.has(key)) continue;
      vistos.add(key);
      items.push({
        key,
        opportunity_id: process.opportunity_id,
        proceso,
        tipo: accion ? 'accion' : 'entidad',
        actividad: accion?.actividad || null,
        texto: accion ? accion.texto : String(deadline.label || deadline.kind || 'Fecha del cronograma').trim(),
        value: deadline.value,
        day,
        tiene_hora: tenderSemanaTieneHora(deadline.value),
        por_confirmar: contradicha || Boolean(deadline.horaPorConfirmar),
        hecho: accion ? hechas.has(key) : false,
      });
    }
  }
  return items.sort((a, b) => String(a.day).localeCompare(String(b.day)) || String(a.value).localeCompare(String(b.value)));
}
