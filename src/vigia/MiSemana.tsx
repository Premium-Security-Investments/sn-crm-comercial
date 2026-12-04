import { useEffect, useMemo, useState } from 'react';
import { api } from '../apiClient';
import { addBogotaDays, bogotaDay } from './opportunity-decision-rules.js';
import { armarSemana, bogotaMinutes, lunesDe, type CitaOutlook, type EventoSemana, type PlazoLicitacion } from './mi-semana.js';

type FilaSemana = { id: string; company_name: string; stage_name?: string | null; next_action_at: string | null };
type RespuestaOutlook = { conectado: boolean; citas: CitaOutlook[]; motivo: string | null };
type RespuestaLicitaciones = { calendario?: PlazoLicitacion[] };
type RespuestaContratos = { contratos: { nit: string; razon_social: string | null; fecha_fin: string | null }[] };

const HORA_PX = 48;
const DIA_CORTO = new Intl.DateTimeFormat('es-CO', { weekday: 'short', timeZone: 'UTC' });
const DIA_MES = new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'long', timeZone: 'UTC' });
const DIA_MES_ANO = new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const utc = (dia: string) => new Date(`${dia}T12:00:00Z`);
const hora = (minuto: number) => `${((Math.floor(minuto / 60) + 11) % 12) + 1}${minuto % 60 ? `:${String(minuto % 60).padStart(2, '0')}` : ''} ${minuto < 720 ? 'a. m.' : 'p. m.'}`;
const nombre = (texto: string | null) => (texto || 'Sin nombre').toLowerCase().replace(/(^|[\s.(-])\p{L}/gu, letra => letra.toUpperCase());

function useAngosto() {
  const consulta = '(max-width: 760px)';
  const [angosto, setAngosto] = useState(() => typeof window !== 'undefined' && window.matchMedia?.(consulta).matches);
  useEffect(() => {
    const m = window.matchMedia?.(consulta);
    if (!m) return;
    const cambio = () => setAngosto(m.matches);
    m.addEventListener('change', cambio);
    return () => m.removeEventListener('change', cambio);
  }, []);
  return angosto;
}

function Bloque({ e }: { e: EventoSemana }) {
  const alto = Math.max(22, ((e.fin as number) - (e.inicio as number)) / 60 * HORA_PX - 2);
  const ancho = 100 / (e.cols || 1);
  const estilo = { top: `${((e.inicio as number) / 60) * HORA_PX}px`, height: `${alto}px`, left: `calc(${(e.col || 0) * ancho}% + 2px)`, width: `calc(${ancho}% - 4px)` };
  const clase = `semana-bloque es-${e.tipo}${e.vencida ? ' es-vencida' : ''}${e.hecho ? ' es-hecho' : ''}`;
  const contenido = <>
    <strong>{e.titulo}</strong>
    {alto > 34 && <small>{hora(e.inicio as number)}{e.detalle ? ` · ${e.detalle}` : ''}{e.vencida ? ' · vencida' : ''}</small>}
  </>;
  const titulo = `${e.titulo} · ${hora(e.inicio as number)}${e.detalle ? ` · ${e.detalle}` : ''}${e.tipo === 'outlook' ? ' (Outlook)' : ''}`;
  return e.href ? <a className={clase} style={estilo} href={e.href} title={titulo}>{contenido}</a> : <div className={clase} style={estilo} title={titulo}>{contenido}</div>;
}

/**
 * Mi semana (Juan, 2026-12-04): la agenda del comercial como la ve en Outlook. Los bloques azules son las próximas
 * gestiones del CRM (abren la oportunidad); los grises, las citas de Outlook cuando esté conectado (sin conexión no se
 * dice nada: Juan, 2026-12-04, «eso no suma para nada»); arriba de cada día,
 * los contratos que vencen. `perfilId` de otra persona es la vista de dirección sobre un comercial.
 */
export function MiSemana({ filas, now, perfilId, propio = true, licitaciones = false, crm = true }: { filas: FilaSemana[]; now: Date; perfilId?: string; propio?: boolean; licitaciones?: boolean; crm?: boolean }) {
  const hoy = bogotaDay(now) || '';
  const [lunes, setLunes] = useState(() => lunesDe(hoy));
  const [diaMovil, setDiaMovil] = useState(hoy);
  const angosto = useAngosto();
  const [outlook, setOutlook] = useState<RespuestaOutlook | null>(null);
  const [contratos, setContratos] = useState<{ id: string; cliente: string; fecha_fin: string }[]>([]);
  const [plazos, setPlazos] = useState<PlazoLicitacion[]>([]);
  const [plazosError, setPlazosError] = useState('');

  // Licitaciones (2026-12-04): todos los plazos de los procesos abiertos, del mismo cronograma de Mi día de licitaciones.
  useEffect(() => {
    if (!licitaciones || !propio) return;
    let vigente = true;
    api<RespuestaLicitaciones>('/api/tender-mi-dia')
      .then(r => { if (vigente) setPlazos(r.calendario || []); })
      .catch(e => { if (vigente) setPlazosError(e instanceof Error ? e.message : String(e)); });
    return () => { vigente = false; };
  }, [licitaciones, propio]);

  useEffect(() => {
    let vigente = true;
    setOutlook(null);
    api<RespuestaOutlook>(`/api/agt003/mi-semana/outlook?lunes=${lunes}${perfilId && !propio ? `&perfil=${encodeURIComponent(perfilId)}` : ''}`)
      .then(r => { if (vigente) setOutlook(r); })
      .catch(e => { if (vigente) setOutlook({ conectado: false, citas: [], motivo: e instanceof Error ? e.message : String(e) }); });
    return () => { vigente = false; };
  }, [lunes, perfilId, propio]);

  useEffect(() => {
    if (!propio || !crm) return;
    let vigente = true;
    api<RespuestaContratos>('/api/agt003/contratos-clientes?alcance=propios')
      .then(r => { if (vigente) setContratos((r.contratos || []).filter(c => c.fecha_fin).map(c => ({ id: c.nit, cliente: nombre(c.razon_social), fecha_fin: c.fecha_fin as string }))); })
      .catch(() => undefined);
    return () => { vigente = false; };
  }, [propio, crm]);

  const semana = useMemo(() => armarSemana(filas, { now, lunes, contratos, outlook: outlook?.citas || [], licitaciones: plazos }), [filas, now, lunes, contratos, outlook, plazos]);
  const dias = angosto ? semana.dias.filter(d => d.dia === (diaMovil >= semana.lunes && diaMovil <= semana.domingo ? diaMovil : semana.lunes)) : semana.dias;
  const horas = Array.from({ length: (semana.hasta - semana.desde) / 60 }, (_, i) => semana.desde + i * 60);
  const ahora = bogotaMinutes(now) ?? 0;
  const mover = (dias: number) => { const nuevo = addBogotaDays(lunes, dias); setLunes(nuevo); setDiaMovil(nuevo <= hoy && hoy <= addBogotaDays(nuevo, 6) ? hoy : nuevo); };
  const mismoMes = semana.lunes.slice(0, 7) === semana.domingo.slice(0, 7);
  const rango = mismoMes
    ? `${Number(semana.lunes.slice(8))} – ${DIA_MES_ANO.format(utc(semana.domingo))}`
    : `${DIA_MES.format(utc(semana.lunes))} – ${DIA_MES_ANO.format(utc(semana.domingo))}`;
  const hayTodoElDia = dias.some(d => d.todoElDia.length);

  return <section className="mi-semana" aria-label="Mi semana">
    <div className="semana-barra">
      <button type="button" className="secondary" onClick={() => { setLunes(lunesDe(hoy)); setDiaMovil(hoy); }}>Hoy</button>
      <button type="button" className="semana-flecha" aria-label="Semana anterior" onClick={() => mover(-7)}>‹</button>
      <button type="button" className="semana-flecha" aria-label="Semana siguiente" onClick={() => mover(7)}>›</button>
      <h3>{rango}</h3>
      <p className="semana-leyenda">
        {licitaciones && <><i className="es-licitacion" /> Licitación: hacer <i className="es-entidad" /> Licitación: entidad </>}
        {crm && <><i className="es-gestion" /> CRM <i className="es-contrato" /> Contrato </>}
        {outlook?.conectado && <><i className="es-outlook" /> Outlook</>}
      </p>
    </div>
    {semana.vencidasAntes > 0 && lunes === lunesDe(hoy) && <p className="semana-aviso"><strong>{semana.vencidasAntes === 1 ? '1 gestión vencida' : `${semana.vencidasAntes} gestiones vencidas`}</strong> de semanas anteriores no aparece{semana.vencidasAntes === 1 ? '' : 'n'} aquí: están en Mi día, para decidir.</p>}
    {plazosError && <p className="semana-nota">No se pudieron traer los plazos de las licitaciones: {plazosError}</p>}
    {angosto && <div className="semana-chips" role="tablist">{semana.dias.map(d => <button key={d.dia} type="button" role="tab" aria-selected={d.dia === dias[0]?.dia} className={`${d.esHoy ? 'es-hoy' : ''}`} onClick={() => setDiaMovil(d.dia)}>
      <span>{DIA_CORTO.format(utc(d.dia)).replace('.', '')}</span><strong>{Number(d.dia.slice(8))}</strong>{d.eventos.length + d.todoElDia.length > 0 && <i />}
    </button>)}</div>}
    <div className="semana-grilla" style={{ ['--dias' as string]: dias.length }}>
      <div className="semana-cabeza">
        <span />
        {dias.map(d => <div key={d.dia} className={`semana-dia-cab${d.esHoy ? ' es-hoy' : ''}${d.pasado ? ' es-pasado' : ''}`}>
          <strong>{Number(d.dia.slice(8))}</strong><span>{DIA_CORTO.format(utc(d.dia)).replace('.', '')}</span>
        </div>)}
      </div>
      {hayTodoElDia && <div className="semana-todo-dia">
        <span>Todo el día</span>
        {dias.map(d => <div key={d.dia}>{d.todoElDia.map(e => e.href
          ? <a key={e.id} className={`semana-chip es-${e.tipo}${e.vencida ? ' es-vencida' : ''}${e.hecho ? ' es-hecho' : ''}`} href={e.href} title={`${e.titulo}${e.detalle ? ` · ${e.detalle}` : ''}`}><strong>{e.titulo}</strong>{e.detalle && <small>{e.detalle}</small>}</a>
          : <span key={e.id} className={`semana-chip es-${e.tipo}`} title={`${e.titulo}${e.detalle ? ` · ${e.detalle}` : ''}`}><strong>{e.titulo}</strong>{e.detalle && <small>{e.detalle}</small>}</span>)}</div>)}
      </div>}
      <div className="semana-cuerpo" style={{ height: `${horas.length * HORA_PX}px` }}>
        <div className="semana-horas">{horas.map(h => <span key={h} style={{ top: `${((h - semana.desde) / 60) * HORA_PX}px` }}>{hora(h)}</span>)}</div>
        {dias.map(d => <div key={d.dia} className={`semana-col${d.esHoy ? ' es-hoy' : ''}`}>
          {horas.map(h => <i key={h} className="semana-linea" style={{ top: `${((h - semana.desde) / 60) * HORA_PX}px` }} />)}
          <div className="semana-capa" style={{ top: `${-(semana.desde / 60) * HORA_PX}px` }}>
            {d.eventos.map(e => <Bloque key={e.id} e={e} />)}
          </div>
          {d.esHoy && ahora >= semana.desde && ahora <= semana.hasta && <i className="semana-ahora" style={{ top: `${((ahora - semana.desde) / 60) * HORA_PX}px` }} />}
        </div>)}
      </div>
    </div>
    {crm && !licitaciones && semana.total === 0 && <p className="semana-nota">No hay gestiones agendadas en esta semana. Al registrar un seguimiento, la «próxima gestión» aparece aquí a su hora.</p>}
    {licitaciones && !crm && semana.plazos === 0 && <p className="semana-nota">No hay plazos de licitaciones en esta semana.</p>}
  </section>;
}
