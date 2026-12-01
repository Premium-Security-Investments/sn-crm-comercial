// Paquetes .7z (Popayán LP 01 de 2026, 1-dic-2026): la Entidad publicó el pliego definitivo, la respuesta a las
// observaciones y la minuta sólo dentro de «004Definitivos.7z», con dos PDF escaneados y tres avisos en .png. El CRM no
// abría .7z y nadie supo del definitivo hasta el día del plazo.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';
import AdmZip from 'adm-zip';
import {
  evaluateSevenZipListing, extractTenderDocumentText, parseSevenZipTechnicalListing,
} from '../verticales/licitaciones/tender-document-text-extraction.js';
import {
  SEGUNDA_LECTURA_REVISION, TENDER_DOCUMENT_LEGACY_OFFICE_EXTRACTOR_VERSION, legacyOfficeRepairable, readLegacyOfficeDocument, selectLegacyOfficeCandidates,
} from '../verticales/licitaciones/tender-document-legacy-office.js';

const require = createRequire(import.meta.url);

/** Arma un .7z de verdad con 7-Zip (WebAssembly), sin binarios del sistema. */
async function sevenZipOf(files, extraArgs = []) {
  const sevenZip = await require('7z-wasm')({ print: () => {}, printErr: () => {} });
  sevenZip.FS.mkdir('/src');
  for (const [name, data] of Object.entries(files)) {
    const parts = name.split('/');
    for (let i = 1; i < parts.length; i += 1) {
      const dir = `/src/${parts.slice(0, i).join('/')}`;
      try { sevenZip.FS.mkdir(dir); } catch { /* ya existe */ }
    }
    sevenZip.FS.writeFile(`/src/${name}`, Buffer.isBuffer(data) ? data : Buffer.from(data, 'utf8'));
  }
  sevenZip.FS.chdir('/src');
  assert.equal(sevenZip.callMain(['a', '-t7z', ...extraArgs, '/out.7z', ...Object.keys(files)]), 0);
  return Buffer.from(sevenZip.FS.readFile('/out.7z'));
}

function docx(text) {
  const zip = new AdmZip();
  zip.addFile('[Content_Types].xml', Buffer.from('<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'));
  zip.addFile('_rels/.rels', Buffer.from('<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'));
  zip.addFile('word/document.xml', Buffer.from(`<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>${text}</w:t></w:r></w:p></w:body></w:document>`));
  return zip.toBuffer();
}

const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');

test('el extractor abre un .7z y lee cada archivo, en orden por nombre', async () => {
  const paquete = await sevenZipOf({ 'b/0023Contrato.docx': docx('CLAUSULA SEPTIMA GARANTIAS'), 'a/000Rta.txt': 'RESPUESTA A OBSERVACIONES' });
  const result = await extractTenderDocumentText(paquete, '004Definitivos.7z');
  assert.equal(result.status, 'ok');
  assert.equal(result.parser, '7z-archive');
  assert.equal(result.metadata.entry_count, 2);
  assert.ok(result.text.indexOf('RESPUESTA A OBSERVACIONES') < result.text.indexOf('CLAUSULA SEPTIMA'));
  assert.match(result.text, /--- b\/0023Contrato\.docx ---/);
});

test('una imagen dentro del .7z deja el paquete en «gap» y dice cuál falta', async () => {
  const paquete = await sevenZipOf({ 'Pliego.txt': 'PLIEGO DEFINITIVO', '036Aviso.png': PNG });
  const result = await extractTenderDocumentText(paquete, '004Definitivos.7z');
  assert.equal(result.status, 'gap');
  assert.equal(result.metadata.gap_reason, 'archive_incomplete_extraction');
  assert.deepEqual(result.metadata.internal_gaps, [{ entry_name: '036Aviso.png', gap_reason: 'unsupported_type' }]);
});

test('un .7z con clave no se abre: «gap» tipado, sin pedir la clave', async () => {
  const paquete = await sevenZipOf({ 'Pliego.txt': 'PLIEGO' }, ['-pclave']);
  const result = await extractTenderDocumentText(paquete, 'cifrado.7z');
  assert.equal(result.status, 'gap');
  assert.ok(['archive_encrypted', 'archive_unreadable'].includes(result.metadata.gap_reason), result.metadata.gap_reason);
});

test('basura que dice ser .7z es un «gap», no una excepción', async () => {
  const result = await extractTenderDocumentText(Buffer.from('no soy un 7z'), 'falso.7z');
  assert.equal(result.status, 'gap');
  assert.equal(result.metadata.gap_reason, 'archive_unreadable');
});

test('los límites se miden sobre lo declarado, antes de descomprimir', () => {
  const listing = parseSevenZipTechnicalListing([
    '--', 'Path = /paquete/in.7z', 'Type = 7z', 'Physical Size = 1000', 'Solid = +', '',
    '----------', 'Path = carpeta', 'Folder = +', 'Size = 0', 'Attributes = D', '',
    'Path = carpeta/Pliego.pdf', 'Folder = -', 'Size = 5000', 'Packed Size = 900', 'Attributes = A', 'Encrypted = -', '',
    'Path = Aviso.png', 'Size = 800', 'Packed Size = ', 'Attributes = A', '',
    'Path = 002Borradores', 'Size = 0', 'Packed Size = 0', 'Attributes = RDAP', 'Encrypted = -',
  ]);
  assert.equal(listing.physicalSize, 1000);
  assert.deepEqual(listing.entries.map(entry => [entry.name, entry.size, entry.isDirectory]), [['carpeta', 0, true], ['carpeta/Pliego.pdf', 5000, false], ['Aviso.png', 800, false], ['002Borradores', 0, true]], '«RDAP» es carpeta (solo lectura)');
  assert.equal(evaluateSevenZipListing(listing), null);
  const policy = { maxEntryCount: 300, maxEntryExpandedBytes: 25e6, maxTotalExpandedBytes: 50e6, maxCompressionRatio: 300 };
  assert.equal(evaluateSevenZipListing({ physicalSize: 10, entries: [{ name: 'a.pdf', size: 10_000, isDirectory: false }] }, policy), 'compression_ratio_exceeded');
  assert.equal(evaluateSevenZipListing({ physicalSize: 1e6, entries: [{ name: '../fuera.pdf', size: 10, isDirectory: false }] }, policy), 'unsafe_entry_path');
  assert.equal(evaluateSevenZipListing({ physicalSize: 1e6, entries: [{ name: 'a.pdf', size: 30e6, isDirectory: false }] }, policy), 'expanded_size_exceeded');
  assert.equal(evaluateSevenZipListing({ physicalSize: 1e6, entries: [{ name: 'a.pdf', size: 10, isDirectory: false, encrypted: true }] }, policy), 'archive_encrypted');
  assert.equal(evaluateSevenZipListing({ physicalSize: 1e6, entries: Array.from({ length: 301 }, (_, i) => ({ name: `${i}.txt`, size: 1, isDirectory: false })) }, policy), 'too_many_entries');
});

test('la segunda lectura toma los .7z viejos y los paquetes con imágenes o escaneados', () => {
  const gapPaquete = gaps => ({ status: 'gap', metadata: { gap_reason: 'archive_incomplete_extraction', internal_gaps: gaps } });
  assert.equal(legacyOfficeRepairable({ name: '004Definitivos.7z' }, { status: 'gap', metadata: { gap_reason: 'unsupported_type' } }), true, 'cargado antes de que se abrieran .7z');
  assert.equal(legacyOfficeRepairable({ name: '004Definitivos.7z' }, gapPaquete([{ entry_name: '036Aviso.png', gap_reason: 'unsupported_type' }, { entry_name: '001Acta.pdf', gap_reason: 'empty_extraction' }])), true);
  assert.equal(legacyOfficeRepairable({ name: 'ANEXOS.zip' }, gapPaquete([{ entry_name: 'plano.jpg', gap_reason: 'unsupported_type' }])), true);
  assert.equal(legacyOfficeRepairable({ name: 'ANEXOS.zip' }, gapPaquete([{ entry_name: 'plano.jpg', gap_reason: 'unsupported_type' }, { entry_name: 'otro.zip', gap_reason: 'nested_archive_not_supported' }])), false, 'un paquete anidado no se arregla');
  assert.equal(legacyOfficeRepairable({ name: 'ANEXOS.zip' }, gapPaquete([{ entry_name: 'a.pdf', gap_reason: 'extraction_error' }])), false, 'un PDF dañado no es un escaneado');
  assert.equal(legacyOfficeRepairable({ name: 'Aviso.png' }, { status: 'gap', metadata: { gap_reason: 'unsupported_type' } }), false, 'una imagen suelta no es de este pase');
  const versions = [{ id: 'v7z', name: '004Definitivos.7z', current: true, storage_path: 'p', created_at: '2026-11-29' }];
  const rows = [{ id: 'e', document_version_id: 'v7z', extractor_version: 'tender-document-text-extraction@3', status: 'gap', char_count: 0, metadata: { gap_reason: 'unsupported_type' }, created_at: '2026-11-29' }];
  assert.deepEqual(selectLegacyOfficeCandidates(versions, rows).map(row => row.id), ['v7z']);
});

test('en el servidor, el .7z queda completo: el OCR entra como «<nombre>.ocr.txt» y lo demás se lee igual', async () => {
  const legible = 'AVISO DE CONVOCATORIA de la licitación pública para la prestación del servicio de vigilancia en las sedes judiciales de Popayán y del Cauca, con la fecha del cierre y la dirección para la entrega de las ofertas.';
  const paquete = await sevenZipOf({ '013PLiegoCondiciones.txt': 'PLIEGO DEFINITIVO', '036Aviso.png': PNG, '~$bloqueo.docx': 'x' });
  const vistos = [];
  const ocr = { image: async (buffer, name) => { vistos.push(name); return legible; }, pdf: async () => { throw new Error('no hay PDF'); } };
  const read = await readLegacyOfficeDocument({ name: '004Definitivos.7z', mime_type: '' }, paquete, { ocr, convert: async () => { throw new Error('no hay Office viejo'); } });
  assert.deepEqual(vistos, ['036Aviso.png']);
  assert.deepEqual(read.ocr, ['036Aviso.png']);
  assert.equal(read.result.status, 'ok');
  assert.match(read.result.text, /--- 036Aviso\.png\.ocr\.txt ---\nAVISO DE CONVOCATORIA/);
  assert.match(read.result.text, /PLIEGO DEFINITIVO/);
});

test('si el OCR no saca nada legible, el paquete sigue en «gap» (no se inventa texto)', async () => {
  const paquete = await sevenZipOf({ 'Pliego.txt': 'PLIEGO', '036Aviso.png': PNG });
  const read = await readLegacyOfficeDocument({ name: '004Definitivos.7z' }, paquete, { ocr: { image: async () => '|| ~~ ..', pdf: async () => '' } });
  assert.equal(read.result.status, 'gap');
  assert.deepEqual(read.result.metadata.internal_gaps, [{ entry_name: '036Aviso.png.ocr.txt', gap_reason: 'empty_extraction' }]);
});

test('una carpeta del 7z no se lee como archivo aunque la ficha no lo diga, y un error del WebAssembly es un «gap» tipado', async () => {
  const paquete = await sevenZipOf({ '002Borradores/013PLiegoCondiciones.txt': 'PLIEGO', '002Borradores/0023Contrato.txt': 'MINUTA' });
  const result = await extractTenderDocumentText(paquete, '002Borradores.7z');
  assert.equal(result.status, 'ok');
  assert.equal(result.metadata.entry_count, 2);
  const truncado = await extractTenderDocumentText(paquete.subarray(0, Math.floor(paquete.length / 2)), 'truncado.7z');
  assert.equal(truncado.status, 'gap');
  assert.equal(truncado.metadata.gap_reason, 'archive_unreadable');
  assert.doesNotMatch(String(truncado.metadata.error || ''), /object Object/);
  assert.ok(!process.exitCode, 'un 7z dañado no deja el proceso como fallido');
});

test('un intento fallido de una revisión vieja se repite una vez; el de la revisión actual o uno bueno, no', () => {
  const versions = [{ id: 'v7z', name: '002Borradores.7z', current: true, storage_path: 'p', created_at: '2026-11-29' }];
  const carga = { id: 'e0', document_version_id: 'v7z', extractor_version: 'tender-document-text-extraction@3', status: 'gap', char_count: 0, metadata: { gap_reason: 'unsupported_type' }, created_at: '2026-11-29' };
  // La lectura del 1-dic quedó con la etiqueta de la revisión 1; la nueva lleva «-r2» y no choca con la única por etiqueta.
  assert.equal(TENDER_DOCUMENT_LEGACY_OFFICE_EXTRACTOR_VERSION, 'tender-document-legacy-office-r2@4');
  const fallidoViejo = { id: 'e1', document_version_id: 'v7z', extractor_version: 'tender-document-legacy-office@4', status: 'gap', char_count: 0, metadata: { gap_reason: 'extraction_error', error: '[object Object]' }, created_at: '2026-12-01T22:00:00Z' };
  assert.deepEqual(selectLegacyOfficeCandidates(versions, [carga, fallidoViejo]).map(row => row.id), ['v7z'], 'el del 1-dic se repite');
  const fallidoNuevo = { ...fallidoViejo, id: 'e2', extractor_version: TENDER_DOCUMENT_LEGACY_OFFICE_EXTRACTOR_VERSION, metadata: { ...fallidoViejo.metadata, revision: SEGUNDA_LECTURA_REVISION } };
  assert.deepEqual(selectLegacyOfficeCandidates(versions, [carga, fallidoViejo, fallidoNuevo]), [], 'con la revisión actual ya no');
  const bueno = { ...fallidoViejo, id: 'e3', status: 'ok', char_count: 10, metadata: {} };
  assert.equal(SEGUNDA_LECTURA_REVISION, 2);
  assert.deepEqual(selectLegacyOfficeCandidates(versions, [carga, bueno]), [], 'lo que salió bien no se repite');
});

test('la carga de documentos del proceso deja escoger .7z (Popayán publicó el definitivo así)', async () => {
  const { readFileSync } = await import('node:fs');
  const source = readFileSync(new URL('../src/tenders/components/TenderDocumentSection.tsx', import.meta.url), 'utf8');
  assert.match(source, /accept="[^"]*\.7z[^"]*"/);
});
