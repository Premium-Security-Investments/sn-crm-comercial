// AGT-003 — Lectura de los calendarios de Outlook de los comerciales (Juan, 2026-12-04).
//
// Usa permisos de APLICACIÓN de Microsoft Graph (`Calendars.Read`, flujo client_credentials): el servidor lee el
// calendario del comercial aunque nadie tenga sesión abierta. Esto exige que un administrador de Microsoft 365
// conceda el permiso y, para no abrir todos los buzones de la empresa, lo limite al grupo de comerciales
// (RBAC para aplicaciones de Exchange o Application Access Policy). Mientras no esté configurado, el lector no
// existe y la pantalla dice por qué: la semana del CRM funciona igual.
//
// La app delegada «Agente Hermes» (la de la sesión de Juan) NO sirve para esto: entra como Juan, sólo alcanza lo
// suyo y no tiene ningún permiso de calendario (probado el 2026-12-04: 403 en /me/calendar/events).

const GRAPH = 'https://graph.microsoft.com/v1.0';
const TIMEOUT_MS = 15_000;

export function configuracionDeOutlook(entorno = process.env) {
  const tenant = String(entorno.MS_CALENDAR_TENANT_ID || '').trim();
  const cliente = String(entorno.MS_CALENDAR_CLIENT_ID || '').trim();
  const secreto = String(entorno.MS_CALENDAR_CLIENT_SECRET || '').trim();
  return tenant && cliente && secreto ? { tenant, cliente, secreto } : null;
}

export class FallaOutlook extends Error {
  constructor(codigo, mensaje) { super(mensaje); this.codigo = codigo; }
}

/** Convierte una cita de Graph (pedida en UTC) a la forma que usa la grilla. Lo privado sale como «Ocupado». */
export function citaDeGraph(evento) {
  const utc = valor => (valor?.dateTime ? `${String(valor.dateTime).replace(/(\.\d{3})\d*$/, '$1').replace(/Z$/, '')}Z` : null);
  const privado = ['private', 'confidential'].includes(String(evento.sensitivity || '').toLowerCase());
  return {
    id: String(evento.id),
    titulo: privado ? 'Ocupado' : (String(evento.subject || '').trim() || 'Sin asunto'),
    detalle: privado ? '' : String(evento.location?.displayName || '').trim(),
    inicio: utc(evento.start),
    fin: utc(evento.end),
    todoElDia: Boolean(evento.isAllDay),
    cancelada: Boolean(evento.isCancelled),
    libre: String(evento.showAs || '').toLowerCase() === 'free',
  };
}

export function crearLectorOutlook({ entorno = process.env, fetchImpl = globalThis.fetch } = {}) {
  const config = configuracionDeOutlook(entorno);
  if (!config) return null;
  let token = null;
  let vence = 0;

  async function pedir(url, opciones) {
    let respuesta;
    try {
      respuesta = await fetchImpl(url, { ...opciones, signal: AbortSignal.timeout(TIMEOUT_MS) });
    } catch (falla) {
      throw new FallaOutlook('sin_respuesta', `Microsoft no respondió: ${falla?.name || 'error de red'}`);
    }
    const cuerpo = await respuesta.json().catch(() => ({}));
    if (!respuesta.ok) {
      const codigo = cuerpo?.error?.code || cuerpo?.error || `http_${respuesta.status}`;
      throw new FallaOutlook(String(codigo), `Microsoft respondió ${respuesta.status} (${codigo}).`);
    }
    return cuerpo;
  }

  async function acceso() {
    if (token && Date.now() < vence - 60_000) return token;
    const cuerpo = new URLSearchParams({ client_id: config.cliente, client_secret: config.secreto, grant_type: 'client_credentials', scope: 'https://graph.microsoft.com/.default' });
    const r = await pedir(`https://login.microsoftonline.com/${encodeURIComponent(config.tenant)}/oauth2/v2.0/token`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: cuerpo });
    token = r.access_token;
    vence = Date.now() + Number(r.expires_in || 3600) * 1000;
    return token;
  }

  /** Citas del calendario principal de `correo` entre dos instantes ISO. */
  async function citas({ correo, desde, hasta }) {
    const t = await acceso();
    const citasLeidas = [];
    let url = `${GRAPH}/users/${encodeURIComponent(correo)}/calendarView?startDateTime=${encodeURIComponent(desde)}&endDateTime=${encodeURIComponent(hasta)}`
      + '&$select=id,subject,start,end,isAllDay,isCancelled,showAs,sensitivity,location&$orderby=start/dateTime&$top=200';
    for (let pagina = 0; url && pagina < 5; pagina += 1) {
      const r = await pedir(url, { headers: { Authorization: `Bearer ${t}`, Prefer: 'outlook.timezone="UTC"' } });
      citasLeidas.push(...(r.value || []).map(citaDeGraph));
      url = r['@odata.nextLink'] || null;
    }
    return citasLeidas.filter(c => c.inicio && c.fin && !c.cancelada && !c.libre);
  }

  return { citas };
}
