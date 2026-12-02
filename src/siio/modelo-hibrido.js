// Cotizador de modelos de servicio (Gerencia, junto a la Torre). Decisiones de Juan del 24 y 25-nov-2026.
//
// Compara lo que un cliente paga hoy por guardas fijos en sus tiendas con un modelo híbrido:
//   · las tiendas de nivel A conservan su guarda;
//   · todas las tiendas de las zonas que entran al modelo quedan cubiertas por unidades de reacción (una persona en
//     moto, turnos de 12 h, que cubre tiendas de cualquier nivel), en proporción al número de tiendas de cada nivel,
//     de día y de noche;
//   · cada tienda de esas zonas lleva analítica de video con un precio mensual por tienda.
//
// Módulo puro: sin red, sin base y sin reloj. Los datos del cliente (tiendas, valores, merma) y los supuestos
// (precios, proporciones, costos) llegan como parámetro: viven en la base, nunca en el código (confidencialidad).
// Todas las cifras van en millones de pesos al mes, antes de IVA.

export const NIVELES = Object.freeze(['A', 'B', 'C']);

// Cómo entra cada zona (Juan, 2026-11-27):
//   · fuera: sigue como hoy, no suma a la oferta;
//   · guarda_analitica: conserva todos sus guardas y suma la analítica por tienda (p. ej. pueblos sin personal para
//     unidades de reacción);
//   · modelo: modelo híbrido completo (guarda solo en A, unidades de reacción y analítica).
export const MODOS_ZONA = Object.freeze(['fuera', 'guarda_analitica', 'modelo']);

// Cálculo del escenario (Juan, 2-dic-2026):
//   · base: la reacción se cobra por unidades enteras de cada ciudad (unidades × precio de la unidad);
//   · tienda_x_riesgo: «Tienda X Riesgo», el cliente paga un precio por tienda según su tipo (A, B, C o como están):
//     analítica + guarda si tiene + reacción si tiene. La reacción de una tienda es su parte de la unidad en cada turno
//     (precio ÷ tiendas por unidad, de día y de noche), salvo que el escenario fije otro valor por nivel. Las unidades
//     que salen a la calle (y su costo) siguen siendo las enteras de cada ciudad.
export const CALCULOS = Object.freeze(['base', 'tienda_x_riesgo']);
export const esTiendaXRiesgo = (supuestos = {}) => supuestos?.calculo === 'tienda_x_riesgo';

/** Reacción que paga una tienda de cada nivel en Tienda X Riesgo (millones al mes). */
export function reaccionPorTienda(supuestos = {}) {
  const precio = numero(supuestos.precioUnidad);
  const fijada = supuestos.reaccionPorTienda || {};
  const salida = {};
  for (const nivel of NIVELES) {
    const propia = fijada[nivel];
    if (propia !== undefined && propia !== null && propia !== '' && Number.isFinite(Number(propia))) {
      salida[nivel] = Math.max(0, Number(propia));
      continue;
    }
    const dia = positivo(supuestos.proporciones?.[nivel]?.dia);
    const noche = positivo(supuestos.proporciones?.[nivel]?.noche);
    salida[nivel] = (dia ? precio / dia : 0) + (noche ? precio / noche : 0);
  }
  return salida;
}

/** Modo de una zona; los escenarios guardados antes de los modos traen `enModelo` (true = modelo). */
export function modoDeZona(c = {}) {
  if (MODOS_ZONA.includes(c.modo)) return c.modo;
  return c.enModelo === true ? 'modelo' : 'fuera';
}

const numero = (valor, porDefecto = 0) => {
  const n = Number(valor);
  return Number.isFinite(n) ? n : porDefecto;
};
const positivo = valor => {
  const n = numero(valor);
  return n > 0 ? n : null;
};

/** Unidades de reacción de un turno para una zona: suma las fracciones de cada nivel y redondea hacia arriba. */
export function unidadesDeTurno(conteo, proporciones, turno) {
  let fraccion = 0;
  for (const nivel of NIVELES) {
    const tiendas = numero(conteo[nivel]);
    if (!tiendas) continue;
    const porUnidad = positivo(proporciones?.[nivel]?.[turno]);
    if (!porUnidad) return null;
    fraccion += tiendas / porUnidad;
  }
  // Evita que un error de coma flotante (14,999999…) sume una unidad que no existe.
  return Math.ceil(Math.round(fraccion * 1e9) / 1e9);
}

/** Agrupa las tiendas por zona: conteos por nivel, puestos de guarda, valor que se paga hoy y merma. */
export function resumirZonas(tiendas = []) {
  const zonas = new Map();
  for (const tienda of tiendas) {
    const nombre = String(tienda?.zona || '').trim();
    if (!nombre) continue;
    if (!zonas.has(nombre)) {
      zonas.set(nombre, { zona: nombre, tiendas: 0, A: 0, B: 0, C: 0, sinGuarda: 0, puestos: 0, puestosA: 0, tiendasASinGuarda: 0, valor: 0, valorA: 0, merma: 0 });
    }
    const z = zonas.get(nombre);
    const nivel = NIVELES.includes(tienda.nivel) ? tienda.nivel : 'C';
    const puestos = Math.max(0, numero(tienda.puestos));
    const valor = numero(tienda.valor);
    z.tiendas += 1;
    z[nivel] += 1;
    z.puestos += puestos;
    z.valor += valor;
    z.merma += numero(tienda.merma);
    if (!puestos) z.sinGuarda += 1;
    if (nivel === 'A') {
      z.puestosA += puestos;
      z.valorA += valor;
      if (!puestos) z.tiendasASinGuarda += 1;
    }
  }
  return [...zonas.values()];
}

/**
 * Calcula el modelo para todas las zonas.
 * supuestos: {
 *   zonas: { [zona]: { modo: 'fuera' | 'guarda_analitica' | 'modelo', margen, supervisoresHoy } },
 *   precioUnidad, analitica, proporciones: { A|B|C: { dia, noche } },
 *   personasPorTurno, costoPersona, costoAnalitica, valorGuardaNuevo,
 *   reduccionMerma, opcionE: { analitica, parteMerma }
 * }
 */
export function calcularModelo(tiendas, supuestos = {}) {
  const zonasBase = resumirZonas(tiendas);
  const conf = supuestos.zonas || {};
  const precioUnidad = numero(supuestos.precioUnidad);
  const analitica = numero(supuestos.analitica);
  const personasPorTurno = numero(supuestos.personasPorTurno);
  const costoPersona = numero(supuestos.costoPersona);
  const costoAnalitica = numero(supuestos.costoAnalitica);
  const valorGuardaNuevo = numero(supuestos.valorGuardaNuevo);
  const porTienda = esTiendaXRiesgo(supuestos);
  const reaccion = reaccionPorTienda(supuestos);

  const zonas = zonasBase.map(z => {
    const c = conf[z.zona] || {};
    const modo = modoDeZona(c);
    const enModelo = modo === 'modelo';
    const conAnalitica = modo !== 'fuera';
    const margen = numero(c.margen);
    const supervisoresHoy = numero(c.supervisoresHoy);
    const dia = enModelo ? unidadesDeTurno(z, supuestos.proporciones, 'dia') : 0;
    const noche = enModelo ? unidadesDeTurno(z, supuestos.proporciones, 'noche') : 0;
    const unidades = (dia ?? 0) + (noche ?? 0);
    const guardasModelo = enModelo ? z.puestosA + z.tiendasASinGuarda : z.puestos;
    const valorGuardasModelo = enModelo ? z.valorA + z.tiendasASinGuarda * valorGuardaNuevo : z.valor;
    const valorUnidades = !enModelo ? 0
      : porTienda ? NIVELES.reduce((acc, nivel) => acc + z[nivel] * reaccion[nivel], 0)
        : unidades * precioUnidad;
    const valorAnalitica = conAnalitica ? z.tiendas * analitica : 0;
    const personalModelo = valorGuardasModelo + valorUnidades;
    const totalModelo = personalModelo + valorAnalitica;
    // Nuestro lado (interno). Hoy los supervisores no se cobran: su costo sale del margen del guarda.
    const costoSupervisoresHoy = supervisoresHoy * costoPersona;
    const margenHoy = z.valor * margen - costoSupervisoresHoy;
    const personasUnidades = enModelo ? Math.max(unidades * personasPorTurno, supervisoresHoy) : supervisoresHoy;
    const costoModelo = valorGuardasModelo * (1 - margen) + personasUnidades * costoPersona + (conAnalitica ? z.tiendas * costoAnalitica : 0);
    return {
      ...z, modo, enModelo, incluida: conAnalitica, margen, supervisoresHoy,
      unidadesDia: dia ?? 0, unidadesNoche: noche ?? 0, unidades, proporcionInvalida: enModelo && (dia === null || noche === null),
      guardasModelo, valorGuardasModelo, valorUnidades, valorAnalitica, personalModelo, totalModelo,
      frenteAHoy: totalModelo - z.valor,
      costoHoy: z.valor - margenHoy, margenHoy, personasUnidades, costoModelo, margenModelo: totalModelo - costoModelo,
    };
  });

  // La oferta suma las zonas que llevan algo nuevo: modelo completo o guarda con analítica.
  const enModelo = zonas.filter(z => z.incluida);
  const suma = (lista, campo) => lista.reduce((acc, z) => acc + numero(z[campo]), 0);
  const total = {};
  for (const campo of ['tiendas', 'A', 'B', 'C', 'sinGuarda', 'puestos', 'guardasModelo', 'unidadesDia', 'unidadesNoche', 'unidades', 'valor', 'valorGuardasModelo', 'valorUnidades', 'valorAnalitica', 'personalModelo', 'totalModelo', 'frenteAHoy', 'merma', 'costoHoy', 'margenHoy', 'personasUnidades', 'costoModelo', 'margenModelo']) {
    total[campo] = suma(enModelo, campo);
  }
  total.frenteAHoyPct = total.valor ? total.frenteAHoy / total.valor : 0;

  // Central de monitoreo (Juan, 2026-11-27): hoy hay un centro por CEDI; con el modelo se concentran en menos centros y con
  // menos operadores, y desde ellos se monitorean todas las tiendas. Los operadores no se le cobran aparte al cliente (van
  // dentro de los puestos de los CEDI); su costo se resta en los dos márgenes, hoy y con el modelo.
  const central = supuestos.central || {};
  const personasPorPuestoCentral = numero(central.personasPorPuesto, 3);
  const personasCentralHoy = numero(central.puestosHoy) * personasPorPuestoCentral;
  const personasCentralModelo = numero(central.puestosModelo) * personasPorPuestoCentral;
  const ahorroCentral = (personasCentralHoy - personasCentralModelo) * numero(central.costoPersona);
  total.centralPersonasHoy = personasCentralHoy;
  total.centralPersonasModelo = personasCentralModelo;
  total.ahorroCentral = ahorroCentral;
  // La central entra completa como costo, hoy y con el modelo (Juan, 2-dic): así se ve en las dos columnas y la
  // diferencia entre ambas es el ahorro.
  total.costoCentralHoy = personasCentralHoy * numero(central.costoPersona);
  total.costoCentralModelo = personasCentralModelo * numero(central.costoPersona);
  total.costoHoy += total.costoCentralHoy;
  total.margenHoy -= total.costoCentralHoy;
  total.costoModelo += total.costoCentralModelo;
  total.margenModelo -= total.costoCentralModelo;

  // Opciones de precio de la analítica: solo cambia la analítica; el personal es el mismo.
  const costoTotal = total.costoModelo;
  const mermaEvitada = total.merma * numero(supuestos.reduccionMerma);
  const opcionE = supuestos.opcionE || {};
  const opciones = (supuestos.opciones || []).map(op => {
    const esE = op.codigo === 'E';
    const precio = esE ? numero(opcionE.analitica) : numero(op.analitica);
    const valorAnalitica = total.tiendas * precio;
    const parteMerma = esE ? mermaEvitada * numero(opcionE.parteMerma) : 0;
    const paga = total.personalModelo + valorAnalitica + parteMerma;
    const margen = paga - costoTotal;
    return { codigo: op.codigo, etiqueta: op.etiqueta || op.codigo, analiticaPorTienda: precio, valorAnalitica, parteMerma, paga, frenteAHoy: paga - total.valor, margen, margenPct: paga ? margen / paga : 0 };
  });

  const escenariosMerma = [0, 0.1, 0.2, 0.3].map(reduccion => {
    const evitada = total.merma * reduccion;
    return { reduccion, evitada, ahorroModelo: -total.frenteAHoy, beneficio: evitada - total.frenteAHoy };
  });

  // Precio por tipo de tienda (Tienda X Riesgo). Se arma siempre; la pantalla lo muestra en ese cálculo. El guarda es el
  // promedio de lo que pagan hoy las tiendas de ese tipo que lo conservan (más el guarda nuevo de las A sin guarda).
  // Costo por tienda (interno): guarda con el margen de su ciudad, la parte de la unidad de reacción a costo (sin el
  // redondeo de unidades enteras) y la analítica. La central de monitoreo no se reparte por tienda.
  // Margen objetivo: el precio por tienda que da ese margen sobre el costo (costo ÷ (1 − margen)).
  const enModeloZonas = zonas.filter(z => z.enModelo);
  const conGuarda = zonas.filter(z => z.modo === 'guarda_analitica');
  const objetivo = numero(supuestos.margenObjetivo);
  const costoGuardas = lista => lista.reduce((acc, z) => acc + z.valorGuardasModelo * (1 - z.margen), 0);
  const costoReaccion = {};
  for (const nivel of NIVELES) {
    const dia = positivo(supuestos.proporciones?.[nivel]?.dia);
    const noche = positivo(supuestos.proporciones?.[nivel]?.noche);
    costoReaccion[nivel] = personasPorTurno * costoPersona * ((dia ? 1 / dia : 0) + (noche ? 1 / noche : 0));
  }
  const fila = (codigo, etiqueta, tiendasTipo, valorHoy, guardaTotal, reaccionTienda, costoGuardaTotal, costoReaccionTienda) => {
    const guarda = tiendasTipo ? guardaTotal / tiendasTipo : 0;
    const precio = guarda + reaccionTienda + analitica;
    const costo = (tiendasTipo ? costoGuardaTotal / tiendasTipo : 0) + costoReaccionTienda + costoAnalitica;
    const margen = precio - costo;
    const precioObjetivo = objetivo > 0 && objetivo < 1 ? costo / (1 - objetivo) : null;
    return {
      codigo, etiqueta, tiendas: tiendasTipo, guarda, reaccion: reaccionTienda, analitica, precio, subtotal: precio * tiendasTipo,
      hoy: valorHoy, hoyPorTienda: tiendasTipo ? valorHoy / tiendasTipo : 0,
      costo, margen, margenPct: precio ? margen / precio : 0, precioObjetivo,
    };
  };
  // Lo que pagan hoy las tiendas de cada nivel en las ciudades del modelo.
  const hoyPorNivel = { A: 0, B: 0, C: 0 };
  const zonasModelo = new Set(enModeloZonas.map(z => z.zona));
  for (const t of tiendas) {
    if (!zonasModelo.has(String(t?.zona || '').trim())) continue;
    hoyPorNivel[NIVELES.includes(t.nivel) ? t.nivel : 'C'] += numero(t.valor);
  }
  const ETIQUETAS = { A: 'Riesgo alto (A)', B: 'Riesgo medio (B)', C: 'Riesgo bajo (C)' };
  const porTipo = [];
  for (const nivel of NIVELES) {
    const n = suma(enModeloZonas, nivel);
    if (!n) continue;
    const guardas = nivel === 'A' ? suma(enModeloZonas, 'valorGuardasModelo') : 0;
    const costoGuardasNivel = nivel === 'A' ? costoGuardas(enModeloZonas) : 0;
    porTipo.push(fila(nivel, ETIQUETAS[nivel], n, hoyPorNivel[nivel], guardas, reaccion[nivel], costoGuardasNivel, costoReaccion[nivel]));
  }
  const nActual = suma(conGuarda, 'tiendas');
  if (nActual) porTipo.push(fila('actual', 'Como están (guarda + analítica)', nActual, suma(conGuarda, 'valor'), suma(conGuarda, 'valorGuardasModelo'), 0, costoGuardas(conGuarda), 0));

  const costoUnidad = personasPorTurno * costoPersona;
  return {
    zonas, total, porTipo, reaccionPorTienda: reaccion, opciones, escenariosMerma,
    unidad: { costo: costoUnidad, precio: precioUnidad, margenPct: precioUnidad ? 1 - costoUnidad / precioUnidad : 0, pierde: costoUnidad >= precioUnidad },
  };
}
