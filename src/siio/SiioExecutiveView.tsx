import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { api } from '../apiClient';
import { deriveSiioExecutiveSnapshot } from '../siioExecutive';
import { deriveRecommendations, navigateSiioView, uniqueOptions } from './selectors';
import { EmptyState } from './SiioUi';
import { SiioFinancialPulse } from './SiioFinancialPulse';
import { SiioPestanaComercial } from './SiioPestanaComercial';
import { FollowupCell, FollowupComposer } from './SiioFollowups';
import { addDays, isOverdue, openFollowupFor, todayIso, useFollowups, type FollowupDraft } from './followups';
import type { CommercialSummary } from './commercialSummary';
import { deriveEstaSemana } from './estaSemana';
import { pulseReadings, type FinancialPulse } from './financialPulse';
import { deriveOperationsSummary } from './operationsSummary';
import { SiioLoQueFalta } from './SiioLoQueFalta';
import { SiioFuentesAlDia } from './SiioFuentesAlDia';
import { SiioPestanaOperacion } from './SiioPestanaOperacion';
import { SiioRecommendations } from './SiioRecommendations';
import { SiioPreguntas } from './SiioPreguntas';
import { SiioPestanaParametros } from './SiioParametros';
import { SiioNominaPorArea } from './SiioNominaPorArea';
import { EstadoDeCarga, SiioPestanaCartera, SiioPestanaClientes, SiioPestanaResultados, SiioPortada, useTorreAvancys, type PestanaTorre } from './SiioTorreAvancys';
import type { SiioFinancialMetric } from '../siioExecutive';
import type { SiioBootstrapPayload, SiioRouteState } from './types';

function formatPeriod(period: string | null | undefined) {
  if (!period) return 'Sin datos publicados';
  const label = new Intl.DateTimeFormat('es-CO', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${period}T12:00:00Z`));
  return label.charAt(0).toUpperCase() + label.slice(1);
}


type LoadState = 'loading' | 'ready' | 'error';

function useSiioData<T>(path: string) {
  const [data, setData] = useState<T | null>(null);
  const [state, setState] = useState<LoadState>('loading');
  useEffect(() => {
    let active = true;
    setState('loading');
    api<T>(path)
      .then(result => { if (active) { setData(result); setState('ready'); } })
      .catch(() => { if (active) setState('error'); });
    return () => { active = false; };
  }, [path]);
  return [data, state] as const;
}

function monthName(month: number) {
  return new Intl.DateTimeFormat('es-CO', { month: 'short', timeZone: 'UTC' }).format(new Date(Date.UTC(2000, month - 1, 15))).replace('.', '');
}

// Accumulated figures cover January through the cut month; the comparison is the same range one year earlier.
function metricBasis(metric: SiioFinancialMetric, period: string) {
  if (!period) return { current: '', comparison: 'comparativo' };
  const [year, month] = period.split('-').map(Number);
  if (metric.base_value !== 'acumulado') return { current: formatPeriod(period), comparison: `${monthName(month)} ${year - 1}` };
  const range = month === 1 ? monthName(1) : `${monthName(1)}–${monthName(month)}`;
  return { current: `Acumulado ${range} ${year}`, comparison: `${range} ${year - 1}` };
}


const PESTANAS: ReadonlyArray<[PestanaTorre, string]> = [
  ['portada', 'Portada'], ['resultados', 'Resultados'], ['clientes', 'Clientes'], ['cartera', 'Cartera'], ['comercial', 'Comercial y licitaciones'], ['operacion', 'Operación'], ['vigia', 'Vig-IA'], ['parametros', 'Parámetros'], ['fuentes', 'Fuentes y detalle'],
];


export function SiioExecutiveView({ payload, routeState, onNavigate, fuentesExtra = null }: { payload: SiioBootstrapPayload; routeState: Extract<SiioRouteState, { view: 'resumen' }>; onNavigate: (state: SiioRouteState) => void; fuentesExtra?: ReactNode }) {
  const snapshot = useMemo(() => deriveSiioExecutiveSnapshot({
    financialMetrics: payload.financialMetrics,
    payrollAggregates: payload.payrollAggregates,
    sources: payload.sources,
  }, routeState.filters.period), [payload.financialMetrics, payload.payrollAggregates, payload.sources, routeState.filters.period]);
  const periodOptions = useMemo(() => uniqueOptions(payload.financialMetrics.map(metric => metric.period_month)), [payload.financialMetrics]);
  const selectedPeriod = snapshot.financialPeriod || '';
  // El último mes del Excel de Finanzas: hasta ahí manda su cierre; lo de después es de Avancys.
  const ultimoExcel = useMemo(() => payload.financialMetrics.map(metric => metric.period_month).filter(Boolean).sort().pop() || null, [payload.financialMetrics]);
  const financialRows = snapshot.financialRows;
  const recommendations = useMemo(() => deriveRecommendations(snapshot), [snapshot]);
  const operations = useMemo(() => deriveOperationsSummary(payload.operationsMetrics || []), [payload.operationsMetrics]);
  const followups = useFollowups();
  const [followupDraft, setFollowupDraft] = useState<FollowupDraft | null>(null);
  const today = followups.data?.today || todayIso();
  const attentionFollowups = followups.data?.permissions.view ? { list: followups.data, onCreate: setFollowupDraft } : undefined;
  const openFollowups = followups.data?.followups.filter(item => item.status === 'abierto') || [];
  const lateFollowups = openFollowups.filter(item => isOverdue(item, today));
  const [pulse, pulseState] = useSiioData<FinancialPulse | null>(`/api/siio/financial-pulse${selectedPeriod ? `?period=${encodeURIComponent(selectedPeriod)}` : ''}`);
  const [commercial, commercialState] = useSiioData<CommercialSummary>('/api/siio/commercial-summary');
  // Lo que tiene fecha: seguimientos vencidos o por vencer (y su conteo de vencidos para la Portada).
  const estaSemana = useMemo(() => deriveEstaSemana({ commercial, followups: followups.data, today }), [commercial, followups.data, today]);
  const financeNotes = pulse ? pulseReadings(pulse).filter(text => !/provisión|^Enero cerró/.test(text)).slice(0, 2) : [];
  const alertBasis = (recommendation: { id: string; period?: string | null }) => recommendation.id === 'payroll-source-alert'
    ? `Nómina de ${formatPeriod(recommendation.period || snapshot.payrollPeriod).toLowerCase()}`
    : financialRows[0] ? `Estado de resultados, ${metricBasis(financialRows[0], selectedPeriod).current.toLowerCase()}` : 'Periodo financiero seleccionado';
  const torre = useTorreAvancys(pulse);
  const [pestana, setPestana] = useState<PestanaTorre>('portada');
  const refPestanas = useRef<HTMLElement | null>(null);
  const irA = (destino: PestanaTorre) => { setPestana(destino); refPestanas.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  const validationLabel = snapshot.financialValidationStatus === 'validado' ? 'Validación humana registrada' : snapshot.financialValidationStatus === 'sin_datos' ? 'Sin datos publicados' : 'Pendiente de validación financiera';

  return <div className="stack">
    {/* La Torre por pantallas (contrato de la maqueta, Fase 3): la Portada es la primera pestaña — la frase del
        último mes cerrado, los tres bloques y lo que requiere decisión con fichas de plazo. Lo demás, una pestaña
        por pregunta. Lo que no ayuda a decidir no entra. */}
    <nav className="siio-navigation module-segmented-nav siio-pestanas" role="tablist" aria-label="Pantallas de la Torre" ref={refPestanas}>
      {PESTANAS.map(([clave, etiqueta]) => <button key={clave} type="button" role="tab" aria-selected={pestana === clave}
        className={pestana === clave ? 'active' : ''} onClick={() => setPestana(clave)}>{etiqueta}</button>)}
    </nav>
    {/* Mientras llega el cálculo en vivo se ve el último guardado (Juan, 2026-11-20); la Portada lo dice en su cabeza. */}
    {pestana !== 'portada' && (torre.actualizando || torre.errorVivo) ? <p className="siio-nota siio-estado-carga"><EstadoDeCarga t={torre} /></p> : null}

    {pestana === 'portada' ? <section role="tabpanel" aria-label="Portada">
      <SiioPortada t={torre} onIr={(destino, mes) => { if (mes) torre.setMes(mes); irA(destino); }} comercial={commercial} />
    </section> : null}

    {pestana === 'resultados' ? <section className="siio-pantalla" role="tabpanel" aria-label="Resultados"><SiioPestanaResultados t={torre} /></section> : null}
    {pestana === 'clientes' ? <section className="siio-pantalla" role="tabpanel" aria-label="Clientes">
      <SiioPestanaClientes t={torre} />
    </section> : null}
    {pestana === 'cartera' ? <section className="siio-pantalla" role="tabpanel" aria-label="Cartera"><SiioPestanaCartera t={torre} /></section> : null}
    {/* Operación (Juan, 2026-11-17): el cumplimiento del servicio tiene su pestaña; antes era un bloque en Clientes. */}
    {pestana === 'operacion' ? <section className="siio-pantalla" role="tabpanel" aria-label="Operación"><SiioPestanaOperacion notas={torre.torre?.notas_credito} ops={operations} mesCerrado={torre.torre?.mes_cerrado || null} /></section> : null}
    {pestana === 'comercial' ? <section className="siio-pantalla" role="tabpanel" aria-label="Comercial y licitaciones">
      {followupDraft && followupDraft.origin_type !== 'recomendacion_ia' ? <FollowupComposer key={followupDraft.origin_ref || followupDraft.title} draft={followupDraft} onCancel={() => setFollowupDraft(null)} onSaved={() => { setFollowupDraft(null); void followups.reload(); }} /> : null}
      <SiioPestanaComercial summary={commercial} state={commercialState} semana={estaSemana} followups={attentionFollowups} today={today}
        abiertos={openFollowups.length} vencidos={lateFollowups.length} onVerSeguimientos={() => onNavigate(navigateSiioView('seguimiento'))} />
    </section> : null}
    {pestana === 'vigia' ? <section className="siio-pantalla" role="tabpanel" aria-label="Vig-IA">
      {/* Pregúntele a Vig-IA (Juan, 2026-11-19): arriba la caja de preguntas; las recomendaciones de la semana siguen debajo. */}
      <SiioPreguntas />
      <SiioRecommendations canGenerate={['admin', 'gerencia'].includes(payload.currentProfile?.role)} followups={followups.data} today={today} onCreateFollowup={setFollowupDraft} />
      {followupDraft?.origin_type === 'recomendacion_ia' ? <FollowupComposer key={followupDraft.origin_ref || followupDraft.title} draft={followupDraft} onCancel={() => setFollowupDraft(null)} onSaved={() => { setFollowupDraft(null); void followups.reload(); }} /> : null}
    </section> : null}
    {pestana === 'parametros' ? <section className="siio-pantalla" role="tabpanel" aria-label="Parámetros"><SiioPestanaParametros creditos={torre.torre?.creditos ?? null} /></section> : null}
    {pestana === 'fuentes' ? <section className="siio-pantalla" role="tabpanel" aria-label="Fuentes y detalle">
      {/* Fuentes (contrato de la maqueta, Fase 3): primero quién tiene atrasado qué; después el Excel de Finanzas, que sigue
          siendo la fuente del cierre de los meses anteriores a Avancys, y el detalle plegado. Lo que duplicaba una
          pantalla en vivo salió en la poda de la Fase 1 (acumulado, ingreso y horas por cliente, concentración, devengado). */}
      <SiioFuentesAlDia t={torre} excelHasta={ultimoExcel ? ultimoExcel.slice(0, 7) : null}
        forecast={commercial ? { abiertas: commercial.pipeline.open_count, sin_gestion: commercial.pipeline.stale_count, dias: commercial.pipeline.stale_days } : null} />
      <div className="siio-dos-col">
        <section className="siio-panel" aria-label="El Excel de Finanzas">
          <div className="siio-sub"><h2>¿Hasta qué mes manda el cierre de Finanzas?</h2><span className="siio-chip finanzas">{ultimoExcel ? `${formatPeriod(ultimoExcel)} · Excel` : 'Sin Excel publicado'}</span></div>
          <p className="siio-nota" style={{ marginTop: 4 }}>Fuente del cierre oficial de los meses anteriores a Avancys y de la provisión de ingresos. Último publicado: <strong>{formatPeriod(ultimoExcel)}</strong>.</p>
          {fuentesExtra}
          <details className="siio-plegado">
            <summary>Detalle del Excel: lectura del mes y alertas</summary>
            <section className="siio-view-filters" aria-label="Periodo del Excel de Finanzas">
              <label>Periodo financiero
                <select value={routeState.filters.period} onChange={event => onNavigate(navigateSiioView('resumen', { ...routeState.filters, period: event.target.value }))}>
                  <option value="">Último periodo publicado ({formatPeriod(selectedPeriod)})</option>
                  {periodOptions.map(period => <option key={period} value={period}>{formatPeriod(period)}</option>)}
                </select>
              </label>
              <span className={`siio-chip ${snapshot.financialValidationStatus === 'validado' ? 'finanzas' : 'confirmar'}`}>{validationLabel}</span>
            </section>
            {snapshot.financialValidationStatus !== 'validado' ? <p className="siio-nota siio-preliminary-notice" role="status">Lectura preliminar — requiere validación financiera antes de usarse como conclusión ejecutiva.</p> : null}
            {financeNotes.length ? <ul className="siio-lista">{financeNotes.map(note => <li key={note}>{note}</li>)}</ul> : null}
            {recommendations.length ? <>
              <h3 className="siio-alerts-title">Alertas automáticas</h3>
              <p className="siio-nota">Reglas fijas del SIIO que se encienden cuando se cumple una condición; no son recomendaciones de una persona ni de la IA.</p>
              <ul className="siio-alert-list">{recommendations.map(recommendation => <li key={recommendation.id}>
                <strong>{recommendation.title}</strong>
                <span>{recommendation.finding}</span>
                <small>{alertBasis(recommendation)}</small>
                {attentionFollowups ? <FollowupCell existing={openFollowupFor(followups.data, `alerta:${recommendation.id}:${recommendation.period || ''}`)} today={today} canCreate={Boolean(followups.data?.permissions.create)} onCreate={() => setFollowupDraft({ title: `Revisar: ${recommendation.title.replace(/^Lectura preliminar: /, '')}`, owner_label: recommendation.id === 'payroll-source-alert' ? 'Gestión Humana' : 'Finanzas', due_date: addDays(today, 14), origin_type: 'finanzas', origin_ref: `alerta:${recommendation.id}:${recommendation.period || ''}`, origin_label: alertBasis(recommendation) })} /> : null}
              </li>)}</ul>
            </> : null}
            {financialRows.length ? <SiioFinancialPulse pulse={pulse} state={pulseState} financialRows={financialRows} /> : <EmptyState title="Sin métricas financieras publicadas" text="No hay indicadores para el periodo seleccionado." />}
          </details>
        </section>
        <section className="siio-panel" aria-label="Más detalle">
          <h2>Más detalle</h2>
          <SiioNominaPorArea mes={torre.torre?.mes_cerrado || null} />
          <details className="siio-plegado">
            <summary>Lo que falta para completar la Torre, y el dato que destraba cada cosa</summary>
            <SiioLoQueFalta summary={commercial} />
          </details>
        </section>
      </div>
    </section> : null}
  </div>;
}
