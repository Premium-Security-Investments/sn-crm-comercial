// Calculadora de la oferta económica de vigilancia (arquitectura de conocimiento, fase 1, entrega E2; 2026-12-04).
// El modelo lee el pliego y entrega los datos; este código hace las cuentas. Regla: antes de usar nuestra prima, la
// calculadora tiene que reproducir el presupuesto de la Entidad con SU prima a ±$100 (`verificarContraEntidad`); si no
// cuadra, el error está en la lectura del pliego y no se ofrece precio.
//
// Fórmula de la Supervigilancia, como la aplican los formatos de la Entidad (Barranquilla LP-001-2026, Formato 14.1):
//   tarifa mes = redondeo( (SMLMV × factor + prima) × variable / 30 × días / jornada × horas × (1 + AyS) )
//   valor      = redondeo( tarifa mes × cantidad × días del período / 30 )
//   IVA        = redondeo( subtotal × base AIU × tasa )
// SMLMV proyectado en pesos enteros (lección L-44: con centavos el total se corre +$891).

export const AYS_POR_DEFECTO = Object.freeze({ con_arma: 0.10, sin_arma: 0.08 });
export const IVA_POR_DEFECTO = Object.freeze({ base_aiu: 0.10, tasa: 0.19 });
export const TOLERANCIA_PESOS = 100;

/** Redondeo del pliego: desde ,50 sube. */
export function redondear(valor) {
  return Math.floor(valor + 0.5);
}

/** Proyecta el SMLMV en pesos enteros: cada año = redondeo(año anterior × (1 + incremento)). */
export function proyectarSmlmv(base, { desde, hasta, incremento }) {
  const out = { [desde]: base };
  for (let anio = desde + 1; anio <= hasta; anio += 1) out[anio] = redondear(out[anio - 1] * (1 + incremento));
  return Object.freeze(out);
}

const VARIABLE_DIURNA = 0.4759;
const VARIABLE_NOCTURNA = 0.5241;

/**
 * Descripción del formato → parámetros del servicio. Es una ayuda: el modelo puede pasar los parámetros directo.
 * Devuelve null si no reconoce las horas (mejor no calcular que adivinar).
 */
export function clasificarServicio(descripcion) {
  const d = String(descripcion || '').toUpperCase();
  const horas = Number((d.match(/(\d+)\s*HORAS?/) || d.match(/(\d+)\s*H\b/) || [])[1]);
  if (!Number.isInteger(horas) || horas <= 0 || horas > 24) return null;
  const conArma = !d.includes('SIN ARMA');
  const nocturno = d.includes('NOCTURN');
  const finDeSemana = d.includes('SÁBADO') || d.includes('SABADO');
  if (horas === 24) {
    const todoElMes = d.includes('30 D') || (d.includes('MES') && !d.includes('LUNES'));
    return Object.freeze({ horas, variable: 1, dias_mes: todoElMes ? 30 : 20, jornada: 24, con_arma: conArma });
  }
  if (nocturno && finDeSemana) return Object.freeze({ horas, variable: VARIABLE_NOCTURNA, dias_mes: 10, jornada: 11, con_arma: conArma });
  if (nocturno && d.includes('30')) return Object.freeze({ horas, variable: VARIABLE_NOCTURNA, dias_mes: 30, jornada: 11, con_arma: conArma });
  if (nocturno) return Object.freeze({ horas, variable: VARIABLE_NOCTURNA, dias_mes: 20, jornada: 11, con_arma: conArma });
  return Object.freeze({ horas, variable: VARIABLE_DIURNA, dias_mes: 20, jornada: 13, con_arma: conArma });
}

function numero(valor, nombre, { entero = false, positivo = true } = {}) {
  if (typeof valor !== 'number' || !Number.isFinite(valor) || (positivo ? valor <= 0 : valor < 0) || (entero && !Number.isInteger(valor))) {
    throw new Error(`Dato inválido en la oferta: ${nombre}.`);
  }
  return valor;
}

/** Prima del servicio: número fijo o `{ [horas]: prima }` (lo que no esté, usa `otras`). */
function primaDe(primas, horas) {
  if (typeof primas === 'number') return numero(primas, 'prima', { positivo: false });
  const valor = primas?.[horas] ?? primas?.otras;
  return numero(valor, `prima de ${horas} horas`, { positivo: false });
}

/** Tarifa mes de un servicio. */
export function tarifaMes(servicio, { smlmv, factor, primas, ays = AYS_POR_DEFECTO }) {
  const { horas, variable, dias_mes: diasMes, jornada, con_arma: conArma } = servicio;
  numero(horas, 'horas'); numero(variable, 'variable'); numero(diasMes, 'días del mes'); numero(jornada, 'jornada');
  const bruto = (numero(smlmv, 'SMLMV', { entero: true }) * numero(factor, 'factor') + primaDe(primas, horas))
    * variable / 30 * diasMes / jornada * horas;
  return redondear(bruto * (1 + (conArma ? ays.con_arma : ays.sin_arma)));
}

/**
 * Calcula la oferta completa.
 * @param {{ periodos: Array<{titulo, anio, dias, factor, servicios: Array<{descripcion?, cantidad, horas, variable, dias_mes, jornada, con_arma}>}>,
 *           smlmv: Record<number, number>, primas: number|Record<string, number>, ays?, iva? }} entrada
 */
export function calcularOferta({ periodos, smlmv, primas, ays = AYS_POR_DEFECTO, iva = IVA_POR_DEFECTO }) {
  if (!Array.isArray(periodos) || periodos.length === 0) throw new Error('La oferta no trae períodos.');
  const porAnio = {};
  let total = 0;
  const salida = periodos.map((periodo, indice) => {
    const dias = numero(periodo.dias, `días del período ${indice + 1}`, { entero: true });
    const salarioAnio = smlmv?.[periodo.anio];
    if (salarioAnio === undefined) throw new Error(`Falta el SMLMV de ${periodo.anio}.`);
    let subtotal = 0;
    const servicios = (periodo.servicios || []).map(servicio => {
      const tarifa = tarifaMes(servicio, { smlmv: salarioAnio, factor: periodo.factor, primas, ays });
      const valor = redondear(tarifa * numero(servicio.cantidad, 'cantidad', { entero: true }) * dias / 30);
      subtotal += valor;
      return Object.freeze({ descripcion: servicio.descripcion ?? null, cantidad: servicio.cantidad, tarifa_mes: tarifa, valor_total: valor });
    });
    const impuesto = redondear(subtotal * iva.base_aiu * iva.tasa);
    const totalPeriodo = subtotal + impuesto;
    porAnio[periodo.anio] = (porAnio[periodo.anio] || 0) + totalPeriodo;
    total += totalPeriodo;
    return Object.freeze({ titulo: periodo.titulo ?? `Período ${indice + 1}`, anio: periodo.anio, dias, subtotal, iva: impuesto, total: totalPeriodo, servicios: Object.freeze(servicios) });
  });
  return Object.freeze({ periodos: Object.freeze(salida), por_anio: Object.freeze(porAnio), total });
}

/**
 * Compara el cálculo con la prima de la Entidad contra su presupuesto (y, si se conocen, sus techos por período).
 * `cuadra` es false si cualquier diferencia pasa la tolerancia: entonces no se usa la calculadora para ofertar.
 */
export function verificarContraEntidad(resultado, { total, techos_por_periodo: techos = null }, { tolerancia = TOLERANCIA_PESOS } = {}) {
  const diferencias = [{ concepto: 'total', esperado: total, calculado: resultado.total, diferencia: resultado.total - total }];
  if (Array.isArray(techos)) {
    if (techos.length !== resultado.periodos.length) throw new Error('Los techos no corresponden a los períodos.');
    techos.forEach((techo, i) => diferencias.push({
      concepto: resultado.periodos[i].titulo, esperado: techo, calculado: resultado.periodos[i].total, diferencia: resultado.periodos[i].total - techo,
    }));
  }
  return Object.freeze({
    cuadra: diferencias.every(item => Math.abs(item.diferencia) <= tolerancia),
    tolerancia,
    diferencias: Object.freeze(diferencias.map(Object.freeze)),
  });
}
