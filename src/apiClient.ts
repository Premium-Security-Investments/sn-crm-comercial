let currentAccessToken: string | null = null;
// Sesión del directorio común: su token dura 1 hora y el temporizador del navegador que lo renueva se atrasa con la pestaña en
// segundo plano o el computador suspendido. Por eso, antes de cada petición se pide un token vigente al proveedor y, si el
// servidor responde 401, se renueva una vez y se repite (registros del 30-nov: 401 `firebase_token_expired` al volver).
type TokenProvider = (forzar: boolean) => Promise<string | null>;
let tokenProvider: TokenProvider | null = null;

export function setApiAccessToken(token: string | null) {
  currentAccessToken = token;
}

export function setApiTokenProvider(provider: TokenProvider | null) {
  tokenProvider = provider;
}

async function tokenActual(forzar = false): Promise<string | null> {
  if (tokenProvider) {
    try { const token = await tokenProvider(forzar); if (token) return token; } catch { /* sigue con el token conocido */ }
  }
  return currentAccessToken;
}

async function pedirConToken(url: string, armar: (token: string | null) => RequestInit): Promise<Response> {
  const token = await tokenActual();
  const res = await fetch(url, armar(token));
  if (res.status !== 401 || !tokenProvider) return res;
  const nuevo = await tokenActual(true);
  return nuevo && nuevo !== token ? fetch(url, armar(nuevo)) : res;
}

export async function api<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await pedirConToken(url, token => ({
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options?.headers || {}),
    },
  }));
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw Object.assign(new Error(body.error || `Error ${res.status}`), { status: res.status, code: typeof body.code === 'string' ? body.code : undefined });
  }
  return res.json() as Promise<T>;
}

// Descarga por una ruta same-origin protegida con Bearer. El navegador no adjunta
// el token de sesión a la navegación de un enlace, así que la petición tiene que
// salir de aquí. El backend responde 302 hacia una URL firmada de vigencia corta:
// fetch sigue ese redirect y, por ser de otro origen, la cabecera Authorization no
// viaja con él.
export async function apiDownload(url: string): Promise<Blob> {
  const res = await pedirConToken(url, (token): RequestInit => ({
    headers: token ? { Authorization: `Bearer ${token}` } : ({} as Record<string, string>),
  }));
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw Object.assign(new Error(body.error || `Error ${res.status}`), { status: res.status, code: typeof body.code === 'string' ? body.code : undefined });
  }
  return res.blob();
}

export async function exitTenderOpportunity(opportunityId: string, destination: 'radar' | 'seguimiento', reason = '') {
  return api('/api/tender-opportunity-exit', {
    method: 'POST',
    body: JSON.stringify({ opportunity_id: opportunityId, destination, reason }),
  });
}
