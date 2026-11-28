// Descargas de documentos de SECOP II en fila, con pausa, y con freno ante un bloqueo.
//
// Por qué existe (28-nov-2026): una ráfaga de descargas desde el servidor de tareas hizo que el firewall de SECOP
// (Azure WAF en community.secop.gov.co/Public/Archive/RetrieveFile) respondiera 403 a la IP del servidor durante
// horas. Mientras tanto cada corrida del CRM seguía pidiendo los documentos uno por uno, y así el bloqueo no se
// levantaba. SECOP bloquea por IP; un navegador de una persona sigue bajando normal.
//
// Reglas:
//   1. Una descarga a la vez por proceso, con un intervalo mínimo entre una y otra.
//   2. Si SECOP responde 403 o 429, nadie en este origen (misma IP) vuelve a pedir nada hasta que pase la pausa.
//      La pausa se guarda en la base (psi_secop_download_gate) para que la vean todos los trabajos del servidor,
//      que corren como servicios distintos; si la tabla no existe todavía, la pausa vale al menos en memoria.
//   3. Nunca se intenta esquivar el bloqueo (otra IP, otro navegador simulado, resolver el desafío): se espera.

import os from 'node:os';

export const SECOP_DOWNLOAD_MIN_INTERVAL_MS = 8_000;
export const SECOP_DOWNLOAD_BLOCK_PAUSE_MS = 6 * 60 * 60 * 1000;
export const SECOP_DOWNLOAD_BLOCK_STATUSES = Object.freeze([403, 429]);
const SHARED_STATE_CACHE_MS = 60_000;

export class SecopDescargasEnPausaError extends Error {
  constructor({ pausedUntil, status = null, origin = null } = {}) {
    const hasta = formatColombia(pausedUntil);
    super(status
      ? `SECOP bloqueó las descargas desde este servidor (respondió ${status}); se pausan hasta ${hasta} (hora de Colombia) y se reintenta solo.`
      : `Descargas de SECOP en pausa por un bloqueo anterior hasta ${hasta} (hora de Colombia); se reintenta solo.`);
    this.name = 'SecopDescargasEnPausaError';
    this.code = 'secop_descargas_en_pausa';
    this.pausedUntil = pausedUntil;
    this.status = status;
    this.origin = origin;
  }
}

export function formatColombia(ms) {
  if (!Number.isFinite(ms)) return 'por confirmar';
  return new Intl.DateTimeFormat('es-CO', {
    timeZone: 'America/Bogota', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true,
  }).format(new Date(ms));
}

// El bloqueo es por IP: cada origen de red lleva su propia pausa. Cloud Run sale por otra IP que el servidor de tareas.
export function secopDownloadOrigin(env = process.env, hostname = os.hostname()) {
  const explicit = String(env.SECOP_DOWNLOAD_ORIGIN || '').trim();
  if (explicit) return explicit;
  if (env.K_SERVICE) return `cloud-run:${env.K_SERVICE}`;
  return `host:${hostname}`;
}

function positiveNumber(value, fallback) {
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : fallback;
}

export function createSecopDownloadGate({
  store = null,
  origin = secopDownloadOrigin(),
  minIntervalMs = positiveNumber(process.env.SECOP_DOWNLOAD_MIN_INTERVAL_MS, SECOP_DOWNLOAD_MIN_INTERVAL_MS),
  pauseMs = positiveNumber(process.env.SECOP_DOWNLOAD_BLOCK_PAUSE_MS, SECOP_DOWNLOAD_BLOCK_PAUSE_MS),
  now = () => Date.now(),
  sleep = ms => new Promise(resolve => setTimeout(resolve, ms)),
  log = () => {},
} = {}) {
  const memory = { pausedUntil: null, lastDownloadAt: null, sharedReadAt: null, sharedPausedUntil: null };
  let queue = Promise.resolve();

  async function sharedPausedUntil() {
    if (!store) return null;
    if (memory.sharedReadAt !== null && now() - memory.sharedReadAt < SHARED_STATE_CACHE_MS) return memory.sharedPausedUntil;
    try {
      const state = await store.read(origin);
      memory.sharedPausedUntil = Number.isFinite(state?.pausedUntil) ? state.pausedUntil : null;
    } catch (error) {
      log({ event: 'secop_download_gate_store_read_failed', origin, message: String(error?.message || error) });
      memory.sharedPausedUntil = null;
    }
    memory.sharedReadAt = now();
    return memory.sharedPausedUntil;
  }

  async function currentPause() {
    const shared = await sharedPausedUntil();
    const until = Math.max(memory.pausedUntil ?? -Infinity, shared ?? -Infinity);
    return Number.isFinite(until) && until > now() ? until : null;
  }

  async function block(status) {
    const blockedAt = now();
    const pausedUntil = blockedAt + pauseMs;
    memory.pausedUntil = pausedUntil;
    memory.sharedPausedUntil = pausedUntil;
    memory.sharedReadAt = blockedAt;
    log({ event: 'secop_download_blocked', origin, status, paused_until: new Date(pausedUntil).toISOString() });
    if (store) {
      try { await store.write(origin, { pausedUntil, lastStatus: status, lastBlockedAt: blockedAt }); }
      catch (error) { log({ event: 'secop_download_gate_store_write_failed', origin, message: String(error?.message || error) }); }
    }
    return pausedUntil;
  }

  async function runOne(fetchOnce) {
    const pausedUntil = await currentPause();
    if (pausedUntil) throw new SecopDescargasEnPausaError({ pausedUntil, origin });
    if (memory.lastDownloadAt !== null) {
      const wait = memory.lastDownloadAt + minIntervalMs - now();
      if (wait > 0) await sleep(wait);
    }
    memory.lastDownloadAt = now();
    const response = await fetchOnce();
    memory.lastDownloadAt = now();
    if (SECOP_DOWNLOAD_BLOCK_STATUSES.includes(Number(response?.status))) {
      const until = await block(Number(response.status));
      throw new SecopDescargasEnPausaError({ pausedUntil: until, status: Number(response.status), origin });
    }
    return response;
  }

  return {
    origin,
    // Pone la descarga en la fila. fetchOnce hace UNA petición y devuelve la respuesta sin leer el cuerpo.
    run(fetchOnce) {
      const result = queue.then(() => runOne(fetchOnce));
      queue = result.catch(() => {});
      return result;
    },
    async pausedUntil() { return currentPause(); },
  };
}

// Pausa compartida en la base. Tolera que la migración 242 no haya corrido: lee null y la escritura falla en silencio
// (el gate la registra en el log y sigue con la pausa en memoria).
export function createSupabaseSecopGateStore(database, table = 'psi_secop_download_gate') {
  return {
    async read(origin) {
      const { data, error } = await database.from(table).select('paused_until').eq('origin', origin).maybeSingle();
      if (error) throw error;
      const ms = data?.paused_until ? Date.parse(data.paused_until) : NaN;
      return { pausedUntil: Number.isFinite(ms) ? ms : null };
    },
    async write(origin, { pausedUntil, lastStatus, lastBlockedAt }) {
      const { error } = await database.from(table).upsert({
        origin,
        paused_until: new Date(pausedUntil).toISOString(),
        last_status: lastStatus,
        last_blocked_at: new Date(lastBlockedAt).toISOString(),
        updated_at: new Date(lastBlockedAt).toISOString(),
      }, { onConflict: 'origin' });
      if (error) throw error;
    },
  };
}
