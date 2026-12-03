// El origen declarado de un documento (entidad, tercero, propio, borrador; migración 150) tiene que llegar a la
// pantalla. Antes la proyección pública lo descartaba: todos los documentos se veían «sin declarar» y, al cambiar el
// origen, el selector volvía a «sin declarar» aunque la base sí lo había guardado (Juan, 3-dic-2026, Dosquebradas).
import test from 'node:test';
import assert from 'node:assert/strict';
import { publicTenderDocumentProjection } from '../verticales/licitaciones/tender-document-extraction-persistence.js';

const base = { id: 'c07b55b2-2a79-45fd-883c-6c6f14d8aa0c', name: 'SC-327-2026 OBSV A. DOS QUEBRADAS.pdf', current: true, source: 'carga manual' };

test('la proyección pública conserva el origen declarado', () => {
  for (const origin of ['entidad', 'tercero', 'propio', 'borrador']) {
    const projected = publicTenderDocumentProjection({ ...base, origin }, { opportunityId: '15b2d308-5bf7-4268-8d76-6a6b9336f11f' });
    assert.equal(projected.origin, origin, `origen ${origin}`);
  }
});

test('un documento sin origen declarado sigue viajando como null (la pantalla lo muestra como «sin declarar»)', () => {
  const projected = publicTenderDocumentProjection({ ...base, origin: null }, { opportunityId: '15b2d308-5bf7-4268-8d76-6a6b9336f11f' });
  assert.equal(projected.origin, null);
});

test('el origen no abre la puerta a campos internos', () => {
  const projected = publicTenderDocumentProjection({ ...base, origin: 'tercero', storage_path: 'tender-documents/x', extracted_text: 'secreto' }, { opportunityId: '15b2d308-5bf7-4268-8d76-6a6b9336f11f' });
  assert.equal(projected.storage_path, undefined);
  assert.equal(projected.extracted_text, undefined);
});
