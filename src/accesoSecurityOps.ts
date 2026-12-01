// Inicio de sesión común (ensayo, 26-nov-2026): entrar al SIIO con la cuenta del directorio de SecurityOps.
// Usa la API REST de Firebase Auth (sin SDK): correo y clave → token de identidad, que el servidor del SIIO verifica.
// La sesión vive solo en esta pestaña (sessionStorage) y el token se renueva antes de vencer (dura 1 hora).

export type SesionSecurityOps = { idToken: string; refreshToken: string; email: string; venceEn: number };
// modo «ensayo»: enlace aparte en la pantalla; «directorio»: cambio definitivo, la entrada normal usa el directorio.
type Config = { enabled: true; projectId: string; apiKey: string; modo?: 'ensayo' | 'directorio' } | { enabled: false };

const CLAVE = 'siio.sesion.securityops';
const MARGEN_MS = 5 * 60 * 1000;
let config: Config | null = null;
let temporizador: ReturnType<typeof setTimeout> | null = null;
const oyentes = new Set<(sesion: SesionSecurityOps | null) => void>();

export async function configSecurityOps(): Promise<Config> {
  if (config) return config;
  try {
    const res = await fetch('/api/acceso/securityops', { cache: 'no-store' });
    config = res.ok ? await res.json() as Config : { enabled: false };
  } catch {
    config = { enabled: false };
  }
  return config;
}

function guardar(sesion: SesionSecurityOps | null) {
  try {
    if (sesion) sessionStorage.setItem(CLAVE, JSON.stringify(sesion));
    else sessionStorage.removeItem(CLAVE);
  } catch { /* sin almacenamiento: la sesión dura lo que la página */ }
  if (temporizador) clearTimeout(temporizador);
  temporizador = null;
  if (sesion) {
    const espera = Math.max(10_000, sesion.venceEn - Date.now() - MARGEN_MS);
    temporizador = setTimeout(() => { void renovarUnaVez(sesion); }, espera);
  }
  oyentes.forEach(oyente => oyente(sesion));
}

export function sesionGuardada(): SesionSecurityOps | null {
  try {
    const raw = sessionStorage.getItem(CLAVE);
    if (!raw) return null;
    const sesion = JSON.parse(raw) as SesionSecurityOps;
    return sesion?.idToken && sesion.refreshToken ? sesion : null;
  } catch {
    return null;
  }
}

export function alCambiarSesion(oyente: (sesion: SesionSecurityOps | null) => void) {
  oyentes.add(oyente);
  return () => { oyentes.delete(oyente); };
}

const MENSAJES: Record<string, string> = {
  INVALID_LOGIN_CREDENTIALS: 'Correo o clave incorrectos.',
  INVALID_PASSWORD: 'Correo o clave incorrectos.',
  EMAIL_NOT_FOUND: 'Correo o clave incorrectos.',
  USER_DISABLED: 'Esta cuenta está desactivada.',
  TOO_MANY_ATTEMPTS_TRY_LATER: 'Demasiados intentos. Espera unos minutos.',
};

/** Cuando la cuenta tiene doble factor, Google no entrega la sesión: devuelve «falta el código». */
export type PendienteCodigo = { pendiente: string; inscripcion: string; email: string };
export class FaltaCodigo extends Error {
  constructor(public readonly datos: PendienteCodigo) { super('Falta el código de 6 dígitos.'); }
}

function guardarDesdeRespuesta(body: { idToken: string; refreshToken: string; email?: string; expiresIn?: string }, email: string) {
  const sesion = { idToken: body.idToken, refreshToken: body.refreshToken, email: String(body.email || email).toLowerCase(), venceEn: Date.now() + Number(body.expiresIn || 3600) * 1000 };
  guardar(sesion);
  return sesion;
}

export async function entrarConSecurityOps(email: string, clave: string): Promise<SesionSecurityOps> {
  const cfg = await configSecurityOps();
  if (!cfg.enabled) throw new Error('La entrada con SecurityOps no está disponible aquí.');
  const res = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(cfg.apiKey)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: clave, returnSecureToken: true }),
  });
  const body = await res.json().catch(() => ({}));
  if (res.ok && body.mfaPendingCredential) {
    // Solo el código de la aplicación (TOTP): un factor por SMS no lo maneja el SIIO y se dice claro.
    const totp = (body.mfaInfo || []).find((f: { totpInfo?: unknown }) => f.totpInfo);
    if (!totp?.mfaEnrollmentId) throw new Error('Tu cuenta pide un segundo factor que el SIIO no maneja. Contacta al administrador.');
    throw new FaltaCodigo({ pendiente: body.mfaPendingCredential, inscripcion: totp.mfaEnrollmentId, email });
  }
  if (!res.ok || !body.idToken) {
    const codigo = String(body?.error?.message || '').split(' ')[0];
    throw new Error(MENSAJES[codigo] || 'No fue posible entrar con la cuenta de SecurityOps.');
  }
  return guardarDesdeRespuesta(body, email);
}

const MENSAJES_CODIGO: Record<string, string> = {
  INVALID_MFA_PENDING_CREDENTIAL: 'Pasó demasiado tiempo. Vuelve a escribir tu clave.',
  INVALID_VERIFICATION_CODE: 'El código no es válido. Revisa la aplicación y vuelve a intentar.',
  TOO_MANY_ATTEMPTS_TRY_LATER: 'Demasiados intentos. Espera unos minutos.',
};

/** Segundo paso: el código de 6 dígitos de la aplicación del celular. */
export async function confirmarCodigo(datos: PendienteCodigo, codigo: string): Promise<SesionSecurityOps> {
  const cfg = await configSecurityOps();
  if (!cfg.enabled) throw new Error('La entrada con SecurityOps no está disponible aquí.');
  const res = await fetch(`https://identitytoolkit.googleapis.com/v2/accounts/mfaSignIn:finalize?key=${encodeURIComponent(cfg.apiKey)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mfaPendingCredential: datos.pendiente, mfaEnrollmentId: datos.inscripcion, totpVerificationInfo: { verificationCode: codigo } }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.idToken) {
    const c = String(body?.error?.message || '').split(' ')[0];
    throw new Error(MENSAJES_CODIGO[c] || 'No fue posible confirmar el código.');
  }
  return guardarDesdeRespuesta(body, datos.email);
}

/** Inscripción del código (para quien administra el SIIO y todavía no lo tiene). Paso 1: la clave secreta para la app. */
export async function empezarInscripcionCodigo(idToken: string): Promise<{ secreto: string; sesion: string; enlace: string }> {
  const cfg = await configSecurityOps();
  if (!cfg.enabled) throw new Error('No disponible.');
  const res = await fetch(`https://identitytoolkit.googleapis.com/v2/accounts/mfaEnrollment:start?key=${encodeURIComponent(cfg.apiKey)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ idToken, totpEnrollmentInfo: {} }),
  });
  const body = await res.json().catch(() => ({}));
  const info = body?.totpSessionInfo;
  if (!res.ok || !info?.sharedSecretKey) {
    const c = String(body?.error?.message || '').split(' ')[0];
    throw new Error(c === 'CREDENTIAL_TOO_OLD_LOGIN_AGAIN' ? 'Por seguridad, sal y vuelve a entrar antes de activar el código.' : 'No fue posible empezar la activación del código.');
  }
  const cuenta = encodeURIComponent(sesionGuardada()?.email || 'SIIO');
  const enlace = `otpauth://totp/SIIO:${cuenta}?secret=${info.sharedSecretKey}&issuer=SIIO&digits=${info.verificationCodeLength || 6}&period=${info.periodSec || 30}`;
  return { secreto: info.sharedSecretKey, sesion: info.sessionInfo, enlace };
}

/** Paso 2: el primer código de la app confirma la inscripción. Después hay que volver a entrar, ya con código. */
export async function terminarInscripcionCodigo(idToken: string, sesion: string, codigo: string): Promise<void> {
  const cfg = await configSecurityOps();
  if (!cfg.enabled) throw new Error('No disponible.');
  const res = await fetch(`https://identitytoolkit.googleapis.com/v2/accounts/mfaEnrollment:finalize?key=${encodeURIComponent(cfg.apiKey)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ idToken, displayName: 'SIIO', totpVerificationInfo: { sessionInfo: sesion, verificationCode: codigo } }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const c = String(body?.error?.message || '').split(' ')[0];
    throw new Error(MENSAJES_CODIGO[c] || 'No fue posible activar el código.');
  }
  // Constancia en el servidor del SIIO (no lleva secretos); si falla, la activación ya quedó hecha.
  await fetch('/api/acceso/codigo-activado', { method: 'POST', headers: { Authorization: `Bearer ${idToken}` } }).catch(() => undefined);
}

async function renovar(anterior: SesionSecurityOps) {
  const cfg = await configSecurityOps();
  if (!cfg.enabled) { guardar(null); return; }
  let res: Response;
  try {
    res = await fetch(`https://securetoken.googleapis.com/v1/token?key=${encodeURIComponent(cfg.apiKey)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: anterior.refreshToken }).toString(),
    });
  } catch {
    // Sin red (p. ej. el computador recién despierta): no se cierra la sesión; se reintenta en unos segundos.
    guardar(anterior);
    return;
  }
  const body = await res.json().catch(() => ({}));
  // Google rechazó la renovación (cuenta desactivada, clave cambiada, acceso retirado): se cierra la sesión.
  if (!res.ok || !body.id_token) { guardar(null); return; }
  guardar({ idToken: body.id_token, refreshToken: body.refresh_token, email: anterior.email, venceEn: Date.now() + Number(body.expires_in || 3600) * 1000 });
}

// Varias peticiones a la vez (al volver a la pestaña) comparten una sola renovación.
let renovando: Promise<void> | null = null;
function renovarUnaVez(anterior: SesionSecurityOps) {
  if (!renovando) renovando = renovar(anterior).finally(() => { renovando = null; });
  return renovando;
}

/** Token vigente para pedirle algo al SIIO: lo renueva antes si vence en menos de 5 minutos (o si `forzar`). Sin sesión: null. */
export async function tokenVigente(forzar = false): Promise<string | null> {
  const sesion = sesionGuardada();
  if (!sesion) return null;
  if (forzar || sesion.venceEn - Date.now() <= MARGEN_MS) {
    await renovarUnaVez(sesion);
    return sesionGuardada()?.idToken ?? null;
  }
  return sesion.idToken;
}

/** Al recargar la página: si había sesión, la retoma (renovándola si ya está por vencer). */
export async function retomarSesion(): Promise<SesionSecurityOps | null> {
  const sesion = sesionGuardada();
  if (!sesion) return null;
  if (sesion.venceEn - Date.now() <= MARGEN_MS) {
    await renovarUnaVez(sesion);
    return sesionGuardada();
  }
  guardar(sesion);
  return sesion;
}

/** «¿Olvidaste tu contraseña?» contra el directorio: Google manda el correo (en español) para poner una clave nueva. */
export async function enviarCorreoDeClave(email: string): Promise<void> {
  const cfg = await configSecurityOps();
  if (!cfg.enabled) throw new Error('La recuperación de clave no está disponible aquí.');
  const res = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:sendOobCode?key=${encodeURIComponent(cfg.apiKey)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Firebase-Locale': 'es' },
    body: JSON.stringify({ requestType: 'PASSWORD_RESET', email, continueUrl: window.location.origin }),
  });
  // Por seguridad no se distingue si el correo existe: la respuesta es la misma.
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    const codigo = String(body?.error?.message || '').split(' ')[0];
    if (codigo === 'TOO_MANY_ATTEMPTS_TRY_LATER') throw new Error(MENSAJES[codigo]);
    if (codigo !== 'EMAIL_NOT_FOUND') throw new Error('No fue posible enviar el correo. Intenta de nuevo.');
  }
}

export function salirDeSecurityOps() {
  guardar(null);
}
