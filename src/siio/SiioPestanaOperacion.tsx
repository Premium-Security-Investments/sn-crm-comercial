import { useEffect, useState } from 'react';
import { CifraKit, conGuardado, millones, sinCodigo, type NotasCredito } from './SiioTorreAvancys';
import { SiioOperationsDetail } from './SiioOperationsPanel';
import { monthLabel, provisionRate, regionalName, type Actas, type CalidadRondas, type OperationsSummary, type Semana, type Tecnicos } from './operationsSummary';

// Operación (definida con Juan el 2026-11-17): cinco preguntas, con las reglas de la Portada. La 1 queda reservada hasta
// que haya fuente (la Programación del SIIO no se usa; Juan consigue el dato). Las notas crédito salen en vivo de Avancys;
// lo de SecurityOps, de la última extracción, con su fecha a la vista y aviso cuando está vieja.

// Desde estos días la extracción de SecurityOps se considera vieja y se dice arriba en ámbar.
export const DIAS_EXTRACCION_VIEJA = 2;
const cuenta = (n: number) => n.toLocaleString('es-CO');
const mayuscula = (texto: string) => texto.charAt(0).toUpperCase() + texto.slice(1);
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const nombreMes = (mes: string) => MESES[Number(mes.slice(5, 7)) - 1] || mes;
const mesAnterior = (mes: string) => {
  const [anio, numero] = mes.split('-').map(Number);
  return numero === 1 ? `${anio - 1}-12` : `${anio}-${String(numero - 1).padStart(2, '0')}`;
};
const fechaLarga = (iso: string) => new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'long', timeZone: 'America/Bogota' }).format(new Date(iso));

function Encabezado({ pregunta, periodo, tono = 'vivo' }: { pregunta: string; periodo: string; tono?: 'vivo' | 'confirmar' }) {
  return <div className="siio-sub" style={{ marginBottom: 6 }}>
    <h2>{pregunta}</h2>
    <span className={`siio-chip ${tono}`}>{periodo}</span>
  </div>;
}

// 2. ¿Cuánto nos descuentan por servicio no prestado? Del mes anterior (cerrado de facturación) contra el previo.
function NotasDelMes({ notas, hoy }: { notas: NotasCredito | null | undefined; hoy: Date }) {
  if (notas?.error) return <p className="siio-alert-text">No se pudieron leer las notas crédito de Avancys: {notas.error}</p>;
  const mes = mesAnterior(hoy.toISOString().slice(0, 7));
  const fila = notas?.meses?.[mes];
  const previo = notas?.meses?.[mesAnterior(mes)];
  if (!fila) return <p className="siio-nota">Sin notas crédito de {nombreMes(mes)} en Avancys.</p>;
  const sinMotivo = fila.sin_motivo.valor + fila.otro.valor;
  const notasSinMotivo = fila.sin_motivo.notas + fila.otro.notas;
  const dif = previo ? fila.no_prestado.valor - previo.no_prestado.valor : null;
  return <>
    <div className="siio-cifras siio-cifras-3">
      <CifraKit etiqueta="Servicio no prestado" valor={millones(fila.no_prestado.valor)} tono={dif !== null && dif > 1e6 ? 'mal' : undefined}
        nota={<>{cuenta(fila.no_prestado.notas)} {fila.no_prestado.notas === 1 ? 'nota que lo dice' : 'notas que lo dicen'}.{previo ? <span className={`ref ${dif !== null && Math.abs(dif) >= 1e6 ? (dif > 0 ? 'mal' : 'bien') : ''}`}>{nombreMes(mesAnterior(mes))}: {millones(previo.no_prestado.valor)}</span> : null}</>} />
      <CifraKit etiqueta="Sin motivo escrito" valor={millones(sinMotivo)}
        nota={<>{cuenta(notasSinMotivo)} notas sin un motivo claro: pueden ser servicio no prestado. Escribir el motivo · <strong>Facturación</strong></>} />
      <CifraKit etiqueta="Correcciones de facturación" valor={millones(fila.correccion.valor)}
        nota={`${cuenta(fila.correccion.notas)} notas que anulan una factura para refacturarla: no es plata perdida.`} />
    </div>
    {fila.clientes.length ? <div className="siio-tabla-wrap" style={{ marginTop: 10 }}><table className="siio-tabla apilable">
      <thead><tr><th>Cliente</th><th className="num">Sin motivo escrito</th><th className="num total">Servicio no prestado</th></tr></thead>
      <tbody>{fila.clientes.map(c => <tr key={c.cliente}>
        <td><span className="nombre">{sinCodigo(c.cliente)}</span></td>
        <td className="num" data-etiqueta="Sin motivo escrito"><strong>{c.sin_motivo ? millones(c.sin_motivo) : '—'}</strong></td>
        <td className="num total"><strong>{c.no_prestado ? millones(c.no_prestado) : '—'}</strong></td>
      </tr>)}</tbody>
    </table></div> : null}
    <p className="siio-nota" style={{ marginTop: 6 }}>Notas crédito de {nombreMes(mes)} en Avancys, sin IVA. El motivo se lee de la referencia de cada nota; Avancys no tiene un campo para él.</p>
  </>;
}

// 3. ¿Qué falló? La semana (últimos 7 días completos) cuando la extracción la trae; si no, el mes.
function LaSemana({ semana }: { semana: Semana }) {
  const pctNoLlego = semana.aprovisionamientos ? semana.noLlego / semana.aprovisionamientos : 0;
  return <div className="siio-cifras siio-cifras-4">
    <CifraKit etiqueta="Novedades críticas o altas" valor={cuenta(semana.novedadesCriticas)} tono={semana.novedadesCriticas ? 'mal' : undefined} nota="registradas por supervisores y motorizados" />
    <CifraKit etiqueta="El camión no llegó" valor={cuenta(semana.noLlego)} tono={pctNoLlego >= 0.05 ? 'mal' : undefined} nota={`de ${cuenta(semana.aprovisionamientos)} aperturas de descargue nocturno`} />
    <CifraKit etiqueta="Revistas canceladas" valor={cuenta(semana.revistasCanceladas)} tono={semana.revistas && semana.revistasCanceladas / semana.revistas >= 0.1 ? 'mal' : undefined} nota={`de ${cuenta(semana.revistas)} revistas nocturnas`} />
    <CifraKit etiqueta="Motorizados que empezaron tarde" valor={cuenta(semana.jornadasTarde)} tono={semana.jornadas && semana.jornadasTarde / semana.jornadas >= 0.5 ? 'mal' : undefined} nota={`de ${cuenta(semana.jornadas)} jornadas de noche`} />
  </div>;
}

// 1. ¿Estamos prestando el servicio que cobramos? (Juan, 2026-12-02: «vamos»). Horas facturadas frente a horas pagadas en
// nómina, por ciudad, del último mes cerrado contra el anterior. Avancys no liga cada guarda a un cliente: por eso es
// por ciudad, con el cliente principal cuando pesa la mitad o más. Cálculo en avancys-horas-prestadas.js.
export const UMBRAL_HORAS = 0.1;
export const PESO_CLIENTE_PRINCIPAL = 0.5;
type FilaHoras = { ciudad: string; facturadas: number; pagadas: number; personas: number; diferencia: number | null; cliente_principal: string | null; participacion: number | null };
type HorasPrestadas = { mes: string; centros?: FilaHoras[]; total?: { facturadas: number; pagadas: number; diferencia: number | null }; sin_centro?: number; legible?: boolean; autenticado?: boolean; motivo?: string; desde_guardado?: boolean; medido_en?: string };
const pct = (valor: number | null) => (valor === null ? '—' : `${valor > 0 ? '+' : ''}${Math.round(valor * 100)}\u00a0%`);
const CON_TILDE: Record<string, string> = { BOGOTA: 'Bogotá', MEDELLIN: 'Medellín', CALARCA: 'Calarcá', QUINDIO: 'Quindío' };
const ciudadBonita = (ciudad: string) => CON_TILDE[ciudad] || ciudad.charAt(0) + ciudad.slice(1).toLowerCase();

function useHoras(mes: string | null) {
  const [datos, setDatos] = useState<HorasPrestadas | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    if (!mes) return;
    setDatos(null); setError(false);
    void conGuardado<HorasPrestadas>(`/api/siio/avancys/horas-prestadas?mes=${encodeURIComponent(mes)}`, { aplicar: setDatos, fallar: () => setError(true) });
  }, [mes]);
  return { datos, error };
}

function HorasPrestadasPorCiudad({ mes }: { mes: string | null }) {
  const actual = useHoras(mes);
  const anterior = useHoras(mes ? mesAnterior(mes) : null);
  if (!mes) return <p className="siio-nota">Esperando el último mes cerrado de Avancys.</p>;
  if (actual.error) return <p className="siio-alert-text">No se pudieron leer las horas de Avancys.</p>;
  const d = actual.datos;
  if (!d) return <p className="siio-nota">Leyendo la nómina y los servicios de Avancys (tarda cerca de un minuto la primera vez)…</p>;
  if (d.legible === false || d.autenticado === false || !d.centros) return <p className="siio-alert-text">Avancys no respondió: {d.motivo || 'sin detalle'}.</p>;
  const previo = new Map((anterior.datos?.centros || []).map(f => [f.ciudad, f.diferencia]));
  const enRojo = d.centros.filter(f => f.diferencia !== null && f.diferencia >= UMBRAL_HORAS);
  return <>
    {enRojo.length ? <p className="siio-alert-text" style={{ marginBottom: 8 }}><strong>{enRojo.map(f => `${ciudadBonita(f.ciudad)} ${pct(f.diferencia)}`).join(' · ')}:</strong> se facturan más horas de las que se pagan en nómina. Aclarar si son horas trabajadas y no pagadas, guardas pagados desde otra ciudad o servicio facturado que no se presta · <strong>Operaciones</strong>.</p> : <p className="siio-nota" style={{ marginBottom: 8 }}>En ninguna ciudad las horas facturadas pasan en más del {Math.round(UMBRAL_HORAS * 100)} % a las pagadas.</p>}
    <div className="siio-tabla-wrap"><table className="siio-tabla apilable">
      <thead><tr><th>Ciudad</th><th className="num">Horas facturadas</th><th className="num">Horas pagadas</th><th className="num total">Diferencia</th><th className="num">{mayuscula(nombreMes(mesAnterior(mes)))}</th></tr></thead>
      <tbody>{d.centros.map(f => <tr key={f.ciudad}>
        <td><span className="nombre">{ciudadBonita(f.ciudad)}</span>{f.cliente_principal && (f.participacion || 0) >= PESO_CLIENTE_PRINCIPAL ? <small className="siio-nota" style={{ display: 'block' }}>{Math.round((f.participacion || 0) * 100)} % {sinCodigo(f.cliente_principal)}</small> : null}</td>
        <td className="num" data-etiqueta="Horas facturadas"><strong>{cuenta(f.facturadas)}</strong></td>
        <td className="num" data-etiqueta="Horas pagadas"><strong>{cuenta(f.pagadas)}</strong><small className="siio-nota" style={{ display: 'block' }}>{cuenta(f.personas)} guardas</small></td>
        <td className={`num total${f.diferencia !== null && f.diferencia >= UMBRAL_HORAS ? ' mal' : ''}`}><strong>{pct(f.diferencia)}</strong></td>
        <td className="num" data-etiqueta={mayuscula(nombreMes(mesAnterior(mes)))}>{previo.has(f.ciudad) ? pct(previo.get(f.ciudad) ?? null) : '—'}</td>
      </tr>)}</tbody>
      {d.total ? <tfoot><tr><th>Total</th><th className="num" data-etiqueta="Horas facturadas">{cuenta(d.total.facturadas)}</th><th className="num" data-etiqueta="Horas pagadas">{cuenta(d.total.pagadas)}</th><th className="num total">{pct(d.total.diferencia)}</th><th className="num">—</th></tr></tfoot> : null}
    </table></div>
    <p className="siio-nota" style={{ marginTop: 6 }}>Horas facturadas: los servicios de vigilancia física vigentes en Avancys, en la ciudad cuyo centro paga a sus guardas. Horas pagadas: la nómina liquidada del mes (días de sueldo × jornada legal + horas extra; sin vacaciones). Por ciudad, no por cliente: Avancys no dice a qué cliente trabaja cada guarda.{d.sin_centro ? ` ${cuenta(d.sin_centro)} horas facturadas en ciudades sin centro de nómina no entran.` : ''}</p>
  </>;
}

// Umbrales en rojo de lo traído el 2026-12-01 (propuesta del agente; se ajustan con Juan si no sirven).
export const UMBRAL_TECNICOS_TARDE = 0.3;
export const UMBRAL_LECTURAS_DUDOSAS = 0.1;

// Lecturas de los puntos de control de las rondas (hoy solo Bogotá): las que quedaron sin GPS o fuera del punto.
function LecturasDudosas({ calidad, previa, mes, mesPrevio }: { calidad: CalidadRondas; previa: CalidadRondas | null; mes: string; mesPrevio: string }) {
  const pct = calidad.lecturas ? calidad.dudosas / calidad.lecturas : 0;
  return <CifraKit etiqueta="Lecturas de ronda dudosas" valor={cuenta(calidad.dudosas)} tono={pct >= UMBRAL_LECTURAS_DUDOSAS ? 'mal' : undefined}
    nota={<>de {cuenta(calidad.lecturas)} lecturas de puntos de control en {mes}: sin GPS o fuera del punto.{previa?.lecturas ? <span className="ref">{mayuscula(mesPrevio)}: {cuenta(previa.dudosas)} de {cuenta(previa.lecturas)}</span> : null}</>} />;
}

function QueFallo({ ops }: { ops: OperationsSummary }) {
  const actual = ops.totals.current;
  const tasa = provisionRate(actual);
  const fallidos = Math.max(0, actual.aprovProgramados - actual.aprovCumplidos);
  const sinVisita = Math.max(0, actual.puestos - actual.visitados);
  return <div className={`siio-cifras ${ops.calidadRondas ? 'siio-cifras-4' : 'siio-cifras-3'}`}>
    <CifraKit etiqueta="Aprovisionamientos sin cumplir" valor={cuenta(fallidos)} tono={tasa !== null && tasa < 0.95 ? 'mal' : undefined}
      nota={actual.aprovProgramados ? `de ${cuenta(actual.aprovProgramados)} programados: ${Math.round((tasa || 0) * 100)} % cumplido` : 'sin aprovisionamientos programados'} />
    <CifraKit etiqueta="Puestos sin visita de supervisor" valor={cuenta(sinVisita)}
      nota={`de ${cuenta(actual.puestos)} puestos en las regionales que usan SecurityOps`} />
    <CifraKit etiqueta="Visitas de supervisor" valor={cuenta(actual.visitasSupervisor)}
      nota={ops.previousMonth ? `${mayuscula(monthLabel(ops.previousMonth))}: ${cuenta(ops.totals.previous.visitasSupervisor)}` : null} />
    {ops.calidadRondas ? <LecturasDudosas calidad={ops.calidadRondas} previa={ops.calidadRondasPrevia} mes={monthLabel(ops.currentMonth)} mesPrevio={monthLabel(ops.previousMonth)} /> : null}
  </div>;
}

// Actas de novedad de un trabajador que se quedaron esperando el visto bueno de coordinación.
function ActasQuietas({ actas }: { actas: Actas }) {
  if (!actas.enCoordinacion15d) return null;
  const una = actas.enCoordinacion15d === 1;
  return <p className="siio-alert-text" style={{ marginTop: 10 }}><strong>{cuenta(actas.enCoordinacion15d)} {una ? 'acta de novedad de trabajador lleva' : 'actas de novedad de trabajador llevan'} más de 15 días esperando a coordinación</strong>{actas.enCoordinacion > actas.enCoordinacion15d ? ` (de ${cuenta(actas.enCoordinacion)} en ese paso)` : ''}. Mientras no pasen, no llegan a Talento Humano · <strong>Operaciones</strong>.</p>;
}

// Técnicos: puntualidad de la semana, tareas vencidas y cotizaciones que se quedan quietas.
function AtencionTecnica({ tecnicos }: { tecnicos: Tecnicos }) {
  const pctTarde = tecnicos.jornadas7d ? tecnicos.tarde7d / tecnicos.jornadas7d : 0;
  return <div className="siio-cifras siio-cifras-4" style={{ marginTop: 10 }}>
    <CifraKit etiqueta="Técnicos que llegaron tarde" valor={cuenta(tecnicos.tarde7d)} tono={pctTarde >= UMBRAL_TECNICOS_TARDE ? 'mal' : undefined}
      nota={`de ${cuenta(tecnicos.jornadas7d)} jornadas en los últimos 7 días (${Math.round(pctTarde * 100)}\u00a0%)`} />
    <CifraKit etiqueta="Tareas de técnicos vencidas" valor={cuenta(tecnicos.tareasVencidas)} tono={tecnicos.tareasVencidas ? 'mal' : undefined}
      nota={`de ${cuenta(tecnicos.tareasAbiertas)} tareas abiertas: pasó la fecha límite`} />
    <CifraKit etiqueta="Cotizaciones sin aprobar" valor={cuenta(tecnicos.cotizPorAprobar3d)} tono={tecnicos.cotizPorAprobar3d ? 'mal' : undefined}
      nota={`llevan 3 días o más esperando el visto bueno interno (de ${cuenta(tecnicos.cotizPorAprobar)} por aprobar)`} />
    <CifraKit etiqueta="Cotizaciones sin respuesta del cliente" valor={cuenta(tecnicos.cotizCliente7d)} tono={tecnicos.cotizCliente7d ? 'mal' : undefined}
      nota={`enviadas hace 7 días o más (de ${cuenta(tecnicos.cotizConCliente)} con el cliente)`} />
  </div>;
}

export function SiioPestanaOperacion({ notas, ops, hoy = new Date(), mesCerrado = null }: { notas: NotasCredito | null | undefined; ops: OperationsSummary | null; hoy?: Date; mesCerrado?: string | null }) {
  const dias = ops?.extractedAt ? Math.floor((hoy.getTime() - new Date(ops.extractedAt).getTime()) / 86400000) : null;
  const corte = ops?.extractedAt ? fechaLarga(ops.extractedAt) : null;
  const periodoOps = ops ? `${mayuscula(monthLabel(ops.currentMonth))} · SecurityOps al ${corte}` : 'Sin datos de SecurityOps';
  const enUso = ops?.regionals.filter(r => r.status === 'en_uso') || [];
  const ciegas = ops?.regionals.filter(r => r.status !== 'en_uso') || [];
  const mesNotas = nombreMes(mesAnterior(hoy.toISOString().slice(0, 7)));
  return <>
    {dias !== null && dias >= DIAS_EXTRACCION_VIEJA ? <div className="siio-aviso-mes" role="note"><p><strong>Las cifras de SecurityOps son del {corte}: tienen {dias} días.</strong> La extracción diaria no ha corrido; mientras tanto, lo de las preguntas 3, 4 y 5 puede haber cambiado · <strong>Innovación</strong>.</p></div> : null}

    <section className="siio-panel" aria-label="¿Estamos prestando el servicio que cobramos?">
      <Encabezado pregunta="¿Estamos prestando el servicio que cobramos?" periodo={mesCerrado ? `${mayuscula(nombreMes(mesCerrado))} · Avancys` : 'Avancys'} />
      <HorasPrestadasPorCiudad mes={mesCerrado} />
    </section>

    <section className="siio-panel" aria-label="¿Cuánto nos descuentan por servicio no prestado?">
      <Encabezado pregunta="¿Cuánto nos descuentan por servicio no prestado?" periodo={`${mayuscula(mesNotas)} · Avancys`} />
      <NotasDelMes notas={notas} hoy={hoy} />
    </section>

    <section className="siio-panel" aria-label="¿Qué falló?">
      <Encabezado pregunta="¿Qué falló?" periodo={ops?.semana && corte ? `Últimos 7 días · SecurityOps al ${corte}` : periodoOps} tono={dias !== null && dias >= DIAS_EXTRACCION_VIEJA ? 'confirmar' : 'vivo'} />
      {ops?.semana ? <LaSemana semana={ops.semana} /> : null}
      {ops ? <>{ops.semana ? <p className="siio-nota" style={{ margin: '10px 0 6px' }}>En lo que va de {monthLabel(ops.currentMonth)}:</p> : null}<QueFallo ops={ops} />{ops.actas ? <ActasQuietas actas={ops.actas} /> : null}</> : <p className="siio-nota">Sin cifras de SecurityOps cargadas.</p>}
    </section>

    <section className="siio-panel" aria-label="¿La atención técnica está al día?">
      <Encabezado pregunta="¿La atención técnica está al día?" periodo={periodoOps} tono={dias !== null && dias >= DIAS_EXTRACCION_VIEJA ? 'confirmar' : 'vivo'} />
      {ops ? <div className="siio-cifras siio-cifras-2">
        <CifraKit etiqueta="Tickets técnicos abiertos" valor={cuenta(ops.totals.current.ticketsAbiertos)} nota={`${cuenta(ops.totals.current.visitasTecnico)} visitas técnicas en ${monthLabel(ops.currentMonth)}`} />
        <CifraKit etiqueta="Con más de 5 días sin respuesta" valor={cuenta(ops.totals.current.ticketsVencidos)} tono={ops.totals.current.ticketsVencidos ? 'mal' : undefined} nota="el plazo de SecurityOps para responder un reporte de falla" />
      </div> : <p className="siio-nota">Sin cifras de SecurityOps cargadas.</p>}
      {ops?.tecnicos ? <AtencionTecnica tecnicos={ops.tecnicos} /> : null}
    </section>

    <section className="siio-panel" aria-label="¿Dónde no estamos midiendo?">
      <Encabezado pregunta="¿Dónde no estamos midiendo?" periodo="A hoy" />
      <ul className="siio-lista">
        <li><strong>Horas prestadas contra cobradas, por cliente:</strong> se miden por ciudad (pregunta 1); por cliente no, porque Avancys no liga cada guarda a un cliente · <strong>Operaciones · Programación</strong>.</li>
        {ops ? <li><strong>Cumplimiento en SecurityOps:</strong> {enUso.length ? `se mide en ${enUso.map(r => regionalName(r.regional)).join(', ')}` : 'todavía no se mide en ninguna regional'}{ciegas.length ? `; ${cuenta(ciegas.reduce((s, r) => s + r.puestos, 0))} puestos en ${ciegas.length} ${ciegas.length === 1 ? 'regional sigue' : 'regionales siguen'} sin cifras (${ciegas.map(r => regionalName(r.regional)).join(', ')})` : ''} · <strong>Operaciones</strong>.</li> : null}
        <li><strong>Motivo de las notas crédito:</strong> las que no lo traen escrito no se pueden separar entre servicio no prestado y otros ajustes · <strong>Facturación</strong>.</li>
      </ul>
      {ops ? <details className="siio-plegado">
        <summary>SecurityOps · detalle por cliente y uso por regional</summary>
        <SiioOperationsDetail summary={ops} />
      </details> : null}
    </section>
  </>;
}
