// Interruptor del cambio definitivo del inicio de sesión: con SIIO_LOGIN_DIRECTORIO=on la entrada normal del SIIO usa el
// directorio común (cuentas de SecurityOps). Apagado por defecto.
export function loginDirectorioActivo(environment = process.env) {
  return String(environment?.SIIO_LOGIN_DIRECTORIO || '').trim().toLowerCase() === 'on';
}
