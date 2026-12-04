// AGT-003 — «Abrir en Outlook» (Juan, 2026-12-04): el correo que propone Vig-IA se abre en el Outlook del propio
// comercial, con destinatario, asunto y cuerpo. El comercial lo revisa y decide si lo envía desde su cuenta. No usa
// ningún permiso de Microsoft: es un enlace. Enviar desde el CRM exige el permiso de aplicación `Mail.Send` que concede
// el administrador (ver el handoff 2026-12-04-AGT-003-mi-semana-y-outlook.md).

/** Evento que llena «Registrar seguimiento» con el correo enviado (lo escucha el formulario de la ficha). */
export const EVENTO_CORREO_ENVIADO = 'vigia:correo-enviado';

/** Outlook en la web (cuentas de trabajo) y la app de correo del celular. */
export const OUTLOOK_WEB = 'https://outlook.office.com/mail/deeplink/compose';
// Topes prudentes de largo de enlace: Outlook web acepta enlaces largos; `mailto:` se corta en muchos celulares.
export const TOPE_WEB = 7500;
export const TOPE_MAILTO = 1900;

const CORREO = /^[^\s@<>(),;:"]+@[^\s@<>(),;:"]+\.[^\s@<>(),;:"]+$/;

/** El primer correo válido del texto del decisor (a veces trae dos separados por coma o punto y coma). */
export function correoDestino(texto) {
  const candidato = String(texto || '').split(/[;,\s]+/).map(parte => parte.trim().replace(/^<|>$/g, '')).find(parte => CORREO.test(parte));
  return candidato || null;
}

const codificar = valor => encodeURIComponent(valor).replace(/%20/g, '%20');

/**
 * Arma el enlace. Si el cuerpo no cabe, lo recorta en el último salto de línea o espacio que quepa y lo avisa
 * (`completo: false`): el cuerpo entero queda copiado para pegarlo.
 */
export function enlaceCorreo({ para, asunto, cuerpo, movil = false }) {
  const destino = correoDestino(para);
  const tope = movil ? TOPE_MAILTO : TOPE_WEB;
  const texto = String(cuerpo || '').replace(/\r\n/g, '\n');
  const armar = parte => {
    if (movil) {
      const consulta = [`subject=${codificar(asunto || '')}`, `body=${codificar(parte.replace(/\n/g, '\r\n'))}`].join('&');
      return `mailto:${destino ? encodeURIComponent(destino).replace(/%40/g, '@') : ''}?${consulta}`;
    }
    const consulta = [destino ? `to=${codificar(destino)}` : null, `subject=${codificar(asunto || '')}`, `body=${codificar(parte)}`].filter(Boolean).join('&');
    return `${OUTLOOK_WEB}?${consulta}`;
  };
  let url = armar(texto);
  if (url.length <= tope) return { url, destino, completo: true };
  // Búsqueda binaria del largo que cabe; luego retrocede a un corte natural.
  let bajo = 0;
  let alto = texto.length;
  while (bajo < alto) {
    const medio = Math.ceil((bajo + alto) / 2);
    if (armar(`${texto.slice(0, medio)}…`).length <= tope) bajo = medio; else alto = medio - 1;
  }
  // Prefiere terminar en un salto de línea (párrafo completo); si queda muy atrás, en un espacio.
  const salto = texto.lastIndexOf('\n', bajo);
  const espacio = texto.lastIndexOf(' ', bajo);
  const corte = salto > bajo * 0.8 ? salto : espacio > bajo * 0.6 ? espacio : bajo;
  const parte = `${texto.slice(0, corte).trimEnd()}…`;
  url = armar(parte);
  return { url, destino, completo: false };
}

/** Texto que queda en «Registrar seguimiento» cuando el comercial confirma que lo envió. */
export function notaDeCorreoEnviado({ asunto, cuerpo, destino }) {
  return `Correo enviado${destino ? ` a ${destino}` : ''}${asunto ? `: «${asunto}»` : ''}.\n\n${String(cuerpo || '').trim()}`.slice(0, 4000);
}
