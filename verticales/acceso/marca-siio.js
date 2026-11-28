// Marca «SIIO» en el directorio común (acordado con Fabián, 28-nov-2026).
//
// El directorio común es el Firebase Auth de SecurityOps, y su función de ingreso (`antesDeIngresar`) rechaza la cuenta
// que no tiene ficha en SecurityOps. Las personas que solo usan el SIIO no tienen ficha. La marca les permite pasar ese
// filtro sin darles nada en SecurityOps (sus reglas exigen ficha y su pantalla muestra «No tienes acceso»).
//
//   siio: true        → la persona tiene un perfil ACTIVO en el SIIO.
//   siio_poder: true  → además es administrador del SIIO (crea usuarios, da permisos): cuenta con poder, Fabián le exige
//                       doble factor igual que a sus administradores.
//
// La marca la pone y la quita SOLO el servidor del SIIO, al guardar un perfil en Usuarios y permisos (acción reservada al
// administrador del SIIO). Se respetan las demás marcas que tenga la cuenta. El SIIO, además, revisa en cada pedido que el
// perfil siga activo: quitar el acceso es inmediato aunque el token de la persona todavía traiga la marca.

export const MARCA_SIIO = 'siio';
export const MARCA_SIIO_PODER = 'siio_poder';
const LIMITE_BYTES_MARCAS = 1000; // límite de Firebase para las marcas de una cuenta

/** Rol del SIIO que cuenta como «con poder» (USERS_MANAGE en access-control.js = administrador). */
export function esPerfilConPoder(role) {
  return String(role || '').trim().toLowerCase() === 'admin';
}

/**
 * Calcula las marcas nuevas a partir de las actuales, sin tocar las que no son del SIIO.
 * @returns {{ marcas: object, cambio: boolean }}
 */
export function calcularMarcasSiio(actuales, { activo, poder }) {
  const base = actuales && typeof actuales === 'object' && !Array.isArray(actuales) ? { ...actuales } : {};
  const antes = JSON.stringify(ordenar(base));
  delete base[MARCA_SIIO];
  delete base[MARCA_SIIO_PODER];
  if (activo) {
    base[MARCA_SIIO] = true;
    if (poder) base[MARCA_SIIO_PODER] = true;
  }
  const marcas = ordenar(base);
  const despues = JSON.stringify(marcas);
  if (despues.length > LIMITE_BYTES_MARCAS) {
    const error = new Error('Las marcas de la cuenta superan el límite del directorio.');
    error.code = 'marcas_demasiado_grandes';
    throw error;
  }
  return { marcas, cambio: antes !== despues };
}

function ordenar(objeto) {
  return Object.fromEntries(Object.entries(objeto).sort(([a], [b]) => a.localeCompare(b)));
}
