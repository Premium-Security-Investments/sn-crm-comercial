// AGT-003 — «Abrir en Outlook» (Juan, 2026-12-04): el correo de Vig-IA se abre en el Outlook del comercial.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { correoDestino, enlaceCorreo, notaDeCorreoEnviado, OUTLOOK_WEB, TOPE_MAILTO, TOPE_WEB } from '../src/vigia/abrir-en-outlook.js';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');

test('toma el primer correo válido del dato del decisor', () => {
  assert.equal(correoDestino('gerente@cliente.com.co'), 'gerente@cliente.com.co');
  assert.equal(correoDestino('Ana <ana@cliente.co>; otro@cliente.co'), 'ana@cliente.co');
  assert.equal(correoDestino('sin correo'), null);
  assert.equal(correoDestino(null), null);
});

test('en computador abre Outlook en la web con destinatario, asunto y cuerpo', () => {
  const r = enlaceCorreo({ para: 'ana@cliente.co', asunto: 'Propuesta & visita', cuerpo: 'Hola Ana,\n¿nos vemos el martes?' });
  assert.equal(r.completo, true);
  assert.equal(r.destino, 'ana@cliente.co');
  const url = new URL(r.url);
  assert.equal(`${url.origin}${url.pathname}`, OUTLOOK_WEB);
  assert.equal(url.searchParams.get('to'), 'ana@cliente.co');
  assert.equal(url.searchParams.get('subject'), 'Propuesta & visita');
  assert.equal(url.searchParams.get('body'), 'Hola Ana,\n¿nos vemos el martes?');
});

test('en celular usa mailto con saltos de línea CRLF; sin destinatario igual abre', () => {
  const r = enlaceCorreo({ para: '', asunto: 'Hola', cuerpo: 'a\nb', movil: true });
  assert.match(r.url, /^mailto:\?subject=Hola&body=a%0D%0Ab$/);
  assert.equal(r.destino, null);
});

test('un cuerpo que no cabe se recorta en un corte natural y lo avisa', () => {
  const largo = Array.from({ length: 400 }, (_, i) => `Párrafo ${i} con texto de prueba.`).join('\n');
  const web = enlaceCorreo({ para: 'a@b.co', asunto: 'x', cuerpo: largo });
  assert.equal(web.completo, false);
  assert.ok(web.url.length <= TOPE_WEB);
  assert.match(new URL(web.url).searchParams.get('body'), /\.…$/);
  const movil = enlaceCorreo({ para: 'a@b.co', asunto: 'x', cuerpo: largo, movil: true });
  assert.equal(movil.completo, false);
  assert.ok(movil.url.length <= TOPE_MAILTO);
});

test('la nota del seguimiento dice a quién, el asunto y el texto', () => {
  assert.equal(notaDeCorreoEnviado({ asunto: 'Visita', cuerpo: 'Hola\n', destino: 'a@b.co' }), 'Correo enviado a a@b.co: «Visita».\n\nHola');
});

test('la propuesta ofrece «Abrir en Outlook» sólo en correo y llena «Registrar seguimiento» al confirmar', () => {
  const copilot = read('../src/vigia/VigiaOpportunityCopilot.tsx');
  assert.match(copilot, /isEmail && onOpenOutlook && <button type="button" onClick=\{onOpenOutlook\}>Abrir en Outlook<\/button>/);
  assert.match(copilot, /Ya lo envié: registrar el seguimiento/);
  assert.match(copilot, /new CustomEvent\(EVENTO_CORREO_ENVIADO/);
  const main = read('../src/main.tsx');
  assert.match(main, /correoDecisor=\{o\.decision_maker_email\}/);
  assert.match(main, /window\.addEventListener\(EVENTO_CORREO_ENVIADO, escuchar\)/);
  assert.match(main, /interaction_type: 'correo', notes: detail\.notes/);
});
