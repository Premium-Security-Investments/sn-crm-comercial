// Gerencia › Cotizador de modelos de servicio (Juan, 2026-11-25). Maqueta aprobada (OneDrive de Juan, carpeta del caso):
// SIIO_cotizador_modelo_hibrido_maqueta_2026-11-25.html. El cálculo es src/siio/modelo-hibrido.js; los datos del cliente
// y los supuestos llegan de la base (GET /api/siio/cotizador-modelos), nunca del código.
import { useEffect, useMemo, useState } from 'react';
import { api } from '../apiClient';
import { calcularModelo, modoDeZona, type ModoZona, type SupuestosModelo, type TiendaModelo, type Nivel } from './modelo-hibrido.js';

const MODOS: { valor: ModoZona; etiqueta: string }[] = [
  { valor: 'modelo', etiqueta: 'Nuevo Modelo' },
  { valor: 'guarda_analitica', etiqueta: 'Guarda y analítica' },
  { valor: 'fuera', etiqueta: 'Modelo Actual' },
];
import './cotizador-modelos.css';

type Escenario = { id: string; name: string; params: SupuestosModelo; is_baseline: boolean; created_at: string };
type Datos = { disponible: boolean; clientes: string[]; cliente: string | null; corte: string | null; tiendas: TiendaModelo[]; escenarios: Escenario[] };

const OPCIONES = [{ codigo: 'A', analitica: 2 }, { codigo: 'B', analitica: 1.5 }, { codigo: 'C', analitica: 1.25 }, { codigo: 'D', analitica: 1 }, { codigo: 'E' }];
const VACIO: SupuestosModelo = {
  zonas: {}, precioUnidad: 0, analitica: 0,
  proporciones: { A: { dia: 10, noche: 10 }, B: { dia: 5, noche: 10 }, C: { dia: 10, noche: 20 } },
  personasPorTurno: 2, costoPersona: 0, costoAnalitica: 0, valorGuardaNuevo: 0, reduccionMerma: 0.1,
  opcionE: { analitica: 0, parteMerma: 0.5 }, opciones: OPCIONES,
  central: { puestosHoy: 0, puestosModelo: 0, personasPorPuesto: 3, costoPersona: 0 },
};

const entero = (n: number) => Math.round(n).toLocaleString('es-CO');
const conSigno = (n: number) => (Math.round(n) > 0 ? '+' : Math.round(n) < 0 ? '−' : '') + entero(Math.abs(n));
const pesos = (n: number) => `$${entero(n)}`;
const pesosSigno = (n: number) => (Math.round(n) > 0 ? '+' : Math.round(n) < 0 ? '−' : '') + pesos(Math.abs(n));
const pct = (n: number) => `${(n * 100).toFixed(1).replace('.', ',')} %`;
const tono = (n: number) => (Math.round(n) <= 0 ? 'cm-bien' : 'cm-mal');

function Numero({ valor, onChange, paso = 1, sufijo }: { valor: number; onChange: (n: number) => void; paso?: number; sufijo?: string }) {
  return <span className="cm-campo"><input type="number" step={paso} min={0} value={Number.isFinite(valor) ? valor : 0} onChange={e => onChange(Number(e.target.value))} />{sufijo && <small>{sufijo}</small>}</span>;
}

export function CotizadorModelos() {
  const [datos, setDatos] = useState<Datos | null>(null);
  const [error, setError] = useState('');
  const [s, setS] = useState<SupuestosModelo>(VACIO);
  const [opcion, setOpcion] = useState('A');
  const [vistaCliente, setVistaCliente] = useState(false);
  const [aviso, setAviso] = useState('');
  const [nombreEscenario, setNombreEscenario] = useState('');

  const cargar = (cliente?: string) => {
    setError('');
    api<Datos>(`/api/siio/cotizador-modelos${cliente ? `?cliente=${encodeURIComponent(cliente)}` : ''}`)
      .then(d => {
        setDatos(d);
        const base = d.escenarios.find(e => e.is_baseline) || d.escenarios[0];
        const zonas = Object.fromEntries([...new Set(d.tiendas.map(t => t.zona))].map(z => [z, { modo: 'fuera' as ModoZona, margen: 0, supervisoresHoy: 0 }]));
        setS(base ? { ...VACIO, ...base.params, zonas: { ...zonas, ...(base.params.zonas || {}) } } : { ...VACIO, zonas });
        setNombreEscenario(base?.name || '');
      })
      .catch(e => setError(e instanceof Error ? e.message : 'No se pudo cargar el cotizador.'));
  };
  useEffect(() => { cargar(); }, []);

  // Precio de la analítica de cada opción: la A es `analitica`; B, C y D viven en `opciones` (las del escenario, o las de
  // partida si el escenario no las trae); la E en `opcionE`. Todas se pueden cambiar desde la pantalla.
  const precioOpcion = (codigo: string) => {
    if (codigo === 'A') return s.analitica;
    if (codigo === 'E') return s.opcionE.analitica;
    return (s.opciones?.find(o => o.codigo === codigo) ?? OPCIONES.find(o => o.codigo === codigo))?.analitica ?? 0;
  };
  const cambiarPrecioOpcion = (codigo: string, n: number) => {
    if (codigo === 'A') return cambiar({ analitica: n });
    if (codigo === 'E') return cambiar({ opcionE: { ...s.opcionE, analitica: n } });
    const base = s.opciones?.length ? s.opciones : OPCIONES;
    cambiar({ opciones: base.map(o => (o.codigo === codigo ? { ...o, analitica: n } : o)) });
  };
  const supuestos = useMemo(() => {
    const analitica = precioOpcion(opcion);
    return { ...s, analitica, opciones: OPCIONES.map(o => ({ ...o, analitica: precioOpcion(o.codigo) })) };
  }, [s, opcion]);
  const r = useMemo(() => (datos ? calcularModelo(datos.tiendas, supuestos) : null), [datos, supuestos]);

  const cambiar = (parcial: Partial<SupuestosModelo>) => setS(prev => ({ ...prev, ...parcial }));
  const central = { ...VACIO.central!, ...(s.central || {}) };
  const cambiarCentral = (parcial: Partial<NonNullable<SupuestosModelo['central']>>) => cambiar({ central: { ...central, ...parcial } });
  const proporcion = (nivel: Nivel, turno: 'dia' | 'noche', n: number) => setS(prev => ({ ...prev, proporciones: { ...prev.proporciones, [nivel]: { ...prev.proporciones[nivel], [turno]: n } } }));
  const zona = (nombre: string, parcial: Partial<SupuestosModelo['zonas'][string]>) => setS(prev => ({ ...prev, zonas: { ...prev.zonas, [nombre]: { ...prev.zonas[nombre], ...parcial } } }));

  const guardar = async () => {
    if (!datos?.cliente) return;
    const nombre = window.prompt('Nombre del escenario', `Escenario ${new Date().toLocaleDateString('es-CO')}`);
    if (!nombre) return;
    try {
      const nuevo = await api<Escenario>('/api/siio/cotizador-modelos/escenarios', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ cliente: datos.cliente, nombre, params: s }) });
      setDatos(d => (d ? { ...d, escenarios: [nuevo, ...d.escenarios] } : d));
      setAviso(`Escenario «${nuevo.name}» guardado.`);
      setNombreEscenario(nuevo.name);
    } catch (e) { setAviso(e instanceof Error ? e.message : 'No se pudo guardar.'); }
  };
  const abrir = (id: string) => {
    const e = datos?.escenarios.find(x => x.id === id);
    if (e) { setS(prev => ({ ...VACIO, ...e.params, zonas: { ...prev.zonas, ...(e.params.zonas || {}) } })); setNombreEscenario(e.name); }
  };

  if (error) return <div className="notice error">{error}</div>;
  if (!datos || !r) return <div className="notice">Cargando el cotizador…</div>;
  if (!datos.disponible || !datos.tiendas.length) return <div className="notice">Todavía no hay datos de clientes cargados para el cotizador.</div>;

  const t = r.total;
  // Personas, no puestos ni turnos (Juan, 2-dic): guardas + supervisores o unidades de reacción + operadores de central.
  const incluidas = r.zonas.filter(z => z.incluida);
  const reaccionDe = (z: typeof incluidas[number]) => (z.enModelo ? z.unidades * s.personasPorTurno : 0);
  const personas = {
    supervisoresHoy: incluidas.reduce((a, z) => a + z.supervisoresHoy, 0),
    reaccion: incluidas.reduce((a, z) => a + reaccionDe(z), 0),
    centralHoy: t.centralPersonasHoy || 0,
    centralModelo: t.centralPersonasModelo || 0,
    hoy: 0, modelo: 0,
  };
  personas.hoy = t.puestos + personas.supervisoresHoy + personas.centralHoy;
  personas.modelo = t.guardasModelo + personas.reaccion + incluidas.filter(z => !z.enModelo).reduce((a, z) => a + z.supervisoresHoy, 0) + personas.centralModelo;
  const peso = (m: ModoZona) => (m === 'modelo' ? 2 : m === 'guarda_analitica' ? 1 : 0);
  const zonasOrdenadas = [...r.zonas].sort((a, b) => peso(b.modo) - peso(a.modo) || b.valor - a.valor);
  return <div className={`cm ${vistaCliente ? 'cm-vista-cliente' : ''}`}>
    <div className="cm-barra">
      <div><strong>Modelo híbrido · {datos.cliente}</strong><small>Datos al {datos.corte} · millones de pesos al mes, antes de IVA</small></div>
      <div className="cm-acciones">
        {datos.escenarios.length > 0 && <select aria-label="Abrir escenario" defaultValue="" onChange={e => abrir(e.target.value)}><option value="" disabled>Abrir escenario…</option>{datos.escenarios.map(e => <option key={e.id} value={e.id}>{e.name}{e.is_baseline ? ' (base)' : ''}</option>)}</select>}
        <div className="cm-seg" role="group" aria-label="Vista"><button type="button" className={!vistaCliente ? 'on' : ''} onClick={() => setVistaCliente(false)}>Vista interna</button><button type="button" className={vistaCliente ? 'on' : ''} onClick={() => setVistaCliente(true)}>Vista cliente</button></div>
        <button type="button" className="cm-principal" onClick={() => void guardar()}>Guardar escenario</button>
      </div>
    </div>
    {aviso && <div className="notice">{aviso}</div>}
    <div className="cm-grilla">
      <aside>
        <section className="cm-hoja"><h2>Ciudades<small>Cómo entra cada una a la oferta</small></h2>
          {zonasOrdenadas.map(z => <div key={z.zona} className="cm-zona">
            <div className="cm-zona-nombre"><strong>{z.zona}</strong><small>{z.tiendas} tiendas</small></div>
            <select aria-label={`Cómo entra ${z.zona}`} value={modoDeZona(s.zonas[z.zona])} onChange={e => zona(z.zona, { modo: e.target.value as ModoZona, enModelo: e.target.value === 'modelo' })}>
              {MODOS.map(m => <option key={m.valor} value={m.valor}>{m.etiqueta}</option>)}
            </select>
          </div>)}
        </section>
        <section className="cm-hoja"><h2>Precios al cliente</h2>
          <label>Unidad de reacción (turno de 12 h)</label><Numero valor={s.precioUnidad} paso={0.5} sufijo="$ M al mes" onChange={n => cambiar({ precioUnidad: n })} />
          <label>Opción de analítica</label>
          <div className="cm-ops">{OPCIONES.map(o => <button type="button" key={o.codigo} className={o.codigo === opcion ? 'on' : ''} onClick={() => setOpcion(o.codigo)}>{o.codigo}</button>)}</div>
          <label>Analítica por tienda (opción {opcion})</label><Numero valor={precioOpcion(opcion)} paso={0.25} sufijo="$ M al mes" onChange={n => cambiarPrecioOpcion(opcion, n)} />
          {opcion === 'E' && <>
            <label>Opción E: parte de la merma evitada</label><Numero valor={Math.round(s.opcionE.parteMerma * 100)} sufijo="%" onChange={n => cambiar({ opcionE: { ...s.opcionE, parteMerma: n / 100 } })} /></>}
        </section>
        <section className="cm-hoja"><h2>Cobertura<small>Tiendas por unidad de reacción · día / noche</small></h2>
          {(['A', 'B', 'C'] as Nivel[]).map(n => <div key={n}><label>Nivel {n}{n === 'A' ? ', con guarda' : ''}</label><span className="cm-par"><Numero valor={s.proporciones[n].dia} onChange={v => proporcion(n, 'dia', v)} /><Numero valor={s.proporciones[n].noche} onChange={v => proporcion(n, 'noche', v)} /></span></div>)}
        </section>
        <section className="cm-hoja"><h2>Merma</h2>
          <label>Reducción de la merma desconocida: <b>{Math.round(s.reduccionMerma * 100)} %</b></label>
          <input type="range" min={0} max={30} step={5} value={Math.round(s.reduccionMerma * 100)} onChange={e => cambiar({ reduccionMerma: Number(e.target.value) / 100 })} />
          <small className="cm-nota">Escenario, no compromiso.</small>
        </section>
        <section className="cm-hoja cm-interna"><h2>Costos nuestros <span className="cm-insignia">INTERNO</span></h2>
          <label>Personas por turno de 12 h</label><Numero valor={s.personasPorTurno} paso={0.1} onChange={n => cambiar({ personasPorTurno: n })} />
          <label>Costo por persona</label><Numero valor={s.costoPersona} paso={0.1} sufijo="$ M al mes" onChange={n => cambiar({ costoPersona: n })} />
          <label>Costo de la analítica por tienda</label><Numero valor={s.costoAnalitica} paso={0.1} sufijo="$ M al mes" onChange={n => cambiar({ costoAnalitica: n })} />
          <h3>Central de monitoreo</h3>
          <label>Puestos de operador 24 h hoy</label><Numero valor={central.puestosHoy} onChange={n => cambiarCentral({ puestosHoy: n })} />
          <label>Puestos de operador 24 h con el modelo</label><Numero valor={central.puestosModelo} onChange={n => cambiarCentral({ puestosModelo: n })} />
          <label>Personas por puesto de 24 h</label><Numero valor={central.personasPorPuesto} paso={0.5} onChange={n => cambiarCentral({ personasPorPuesto: n })} />
          <label>Costo por operador</label><Numero valor={central.costoPersona} paso={0.1} sufijo="$ M al mes" onChange={n => cambiarCentral({ costoPersona: n })} />
          <label>Guarda nuevo en tienda A sin guarda</label><Numero valor={s.valorGuardaNuevo} paso={0.5} sufijo="$ M al mes" onChange={n => cambiar({ valorGuardaNuevo: n })} />
        </section>
      </aside>
      <section>
        <div className="cm-kpis">
          <div className="cm-k"><small>El cliente paga hoy</small><b>${entero(t.valor)} M</b><span>guardas en tienda, al mes</span></div>
          <div className="cm-k cm-dest"><small>Paga con el modelo</small><b>${entero(t.totalModelo)} M</b><span>{r.zonas.filter(z => z.incluida).length} zonas · {t.tiendas} tiendas</span></div>
          <div className="cm-k"><small>Frente a hoy</small><b className={tono(t.frenteAHoy)}>{pesosSigno(t.frenteAHoy)} M</b><span>{pct(t.frenteAHoyPct)} · {pesosSigno(t.frenteAHoy * 12)} M al año</span></div>
          <div className="cm-k"><small>Personas en la operación</small><b>{entero(personas.hoy)} → {entero(personas.modelo)}</b><span>guardas {entero(t.puestos)} → {entero(t.guardasModelo)} · reacción {entero(personas.supervisoresHoy)} → {entero(personas.reaccion)}{personas.centralHoy || personas.centralModelo ? ` · central ${entero(personas.centralHoy)} → ${entero(personas.centralModelo)}` : ''}</span></div>
          <div className="cm-k"><small>Unidades de reacción</small><b>{entero(t.unidades)} turnos</b><span>de 12 h ({entero(t.unidadesDia)} de día · {entero(t.unidadesNoche)} de noche) · {entero(personas.reaccion)} personas</span></div>
        </div>
        <section className="cm-hoja"><h2>Hoy frente al modelo, por ciudad<small>Cantidades en tiendas, puestos, turnos y personas · dinero en millones de pesos al mes, antes de IVA</small></h2>
          <div className="cm-tabla"><table><thead>
            <tr className="cm-grupo"><th></th><th colSpan={5}>Cantidades</th><th colSpan={5}>$ millones al mes</th></tr>
            <tr><th>Ciudad</th><th>Tiendas</th><th>Tiendas A / B / C</th><th>Puestos de guarda hoy → modelo</th><th>Unidades de reacción (turnos 12 h)</th><th>Personas de reacción</th><th>Vigilancia hoy</th><th>Vigilancia con el modelo</th><th>Analítica</th><th>Total con el modelo</th><th>Frente a hoy</th></tr></thead>
            <tbody>{zonasOrdenadas.map(z => <tr key={z.zona} className={z.incluida ? '' : 'cm-fuera'}><td>{z.zona}{z.modo === 'guarda_analitica' && <small className="cm-modo">guarda y analítica</small>}</td><td>{z.tiendas}</td><td>{z.A} / {z.B} / {z.C}</td><td>{z.puestos} → {z.guardasModelo}</td><td>{z.unidades}</td><td>{z.enModelo ? entero(z.unidades * s.personasPorTurno) : '—'}</td><td>{pesos(z.valor)}</td><td>{pesos(z.personalModelo)}</td><td>{pesos(z.valorAnalitica)}</td><td>{pesos(z.totalModelo)}</td><td className={z.incluida ? tono(z.frenteAHoy) : ''}>{z.incluida ? pesosSigno(z.frenteAHoy) : 'sin cambio'}</td></tr>)}</tbody>
            <tfoot><tr><td>Total de la oferta</td><td>{t.tiendas}</td><td>{t.A} / {t.B} / {t.C}</td><td>{t.puestos} → {t.guardasModelo}</td><td>{t.unidades}</td><td>{entero(personas.reaccion)}</td><td>{pesos(t.valor)}</td><td>{pesos(t.personalModelo)}</td><td>{pesos(t.valorAnalitica)}</td><td>{pesos(t.totalModelo)}</td><td className={tono(t.frenteAHoy)}>{pesosSigno(t.frenteAHoy)}</td></tr></tfoot>
          </table></div>
          <small className="cm-nota">Vigilancia = lo que el cliente paga por guardas y unidades de reacción. Personas de reacción = turnos × {num(s.personasPorTurno)} personas por turno.</small>
          {r.zonas.some(z => z.proporcionInvalida) && <div className="notice error">Hay una proporción en cero: cada nivel necesita al menos 1 tienda por unidad.</div>}
        </section>
        <div className="cm-dos">
          <section className="cm-hoja"><h2>Opciones de precio<small>$ millones al mes · lo que paga el cliente frente a hoy</small></h2>
            <div className="cm-tabla"><table><thead><tr><th>Opción</th><th>Analítica que paga el cliente</th><th>Total que paga el cliente (vigilancia + analítica)</th><th>Frente a hoy</th><th className="cm-solo-interna">Margen bruto (% sobre lo que paga el cliente)</th></tr></thead>
              <tbody>{r.opciones.map(o => <tr key={o.codigo} className={o.codigo === opcion ? 'cm-sel' : ''}><td>{o.codigo}{o.codigo === 'E' ? ' (6 meses)' : ''}</td><td>{pesos(o.valorAnalitica)}</td><td>{pesos(o.paga - o.parteMerma)}{o.parteMerma ? ` + ${pesos(o.parteMerma)} por merma` : ''}</td><td className={tono(o.frenteAHoy)}>{pesosSigno(o.frenteAHoy)}</td><td className="cm-solo-interna">{pesos(o.margen)} ({Math.round(o.margenPct * 100)} %)</td></tr>)}</tbody></table></div>
            <small className="cm-nota">Opción E: durante 6 meses el cliente paga la analítica a menor precio más el {Math.round(s.opcionE.parteMerma * 100)} % de la merma que se evite; después pasa a la cuota de la opción A.</small>
          </section>
          <section className="cm-hoja"><h2>Si la merma baja<small>$ millones · beneficio para el cliente con la opción elegida</small></h2>
            <div className="cm-tabla"><table><thead><tr><th>Merma baja</th><th>Merma evitada</th><th>Ahorro del modelo</th><th>Beneficio al mes</th><th>Al año</th></tr></thead>
              <tbody>{r.escenariosMerma.map(m => {
                const parte = opcion === 'E' ? m.evitada * s.opcionE.parteMerma : 0;
                const beneficio = m.beneficio - parte;
                return <tr key={m.reduccion} className={Math.abs(m.reduccion - s.reduccionMerma) < 1e-9 ? 'cm-sel' : ''}><td>{Math.round(m.reduccion * 100)} %</td><td>{pesos(m.evitada)}</td><td>{pesos(m.ahorroModelo)}</td><td className="cm-bien">{pesos(beneficio)}</td><td>{pesos(beneficio * 12)}</td></tr>;
              })}</tbody></table></div>
          </section>
        </div>
        <section className="cm-hoja cm-interna"><h2>Nuestro lado <span className="cm-insignia">INTERNO · no se muestra al cliente</span></h2>
          <table><thead><tr><th>$ millones al mes</th><th>Hoy</th><th>Con el modelo (opción {opcion})</th></tr></thead>
            <tbody><tr><td>Ingreso</td><td>{pesos(t.valor)}</td><td>{pesos(t.totalModelo)}</td></tr><tr><td>Costo directo</td><td>{pesos(t.costoHoy)}</td><td>{pesos(t.costoModelo)}</td></tr>
              {t.ahorroCentral !== 0 && <tr><td>Central de monitoreo ({entero(t.centralPersonasHoy)} → {entero(t.centralPersonasModelo)} operadores), ya restado del costo</td><td></td><td className={t.ahorroCentral > 0 ? 'cm-bien' : 'cm-mal'}>{t.ahorroCentral > 0 ? '−' : '+'}{pesos(Math.abs(t.ahorroCentral))}</td></tr>}</tbody>
            <tfoot><tr><td>Margen bruto (antes de gastos indirectos)</td><td>{pesos(t.margenHoy)} ({t.valor ? Math.round((t.margenHoy / t.valor) * 100) : 0} %)</td><td>{pesos(t.margenModelo)} ({t.totalModelo ? Math.round((t.margenModelo / t.totalModelo) * 100) : 0} %)</td></tr></tfoot></table>
          <small className="cm-nota">Margen bruto: ingreso menos guardas, unidades de reacción, analítica y central. No descuenta gastos indirectos (administración, oficinas, supervisión general), impuestos, renta, intereses ni inversión inicial.</small>
          {r.unidad.pierde
            ? <div className="notice error">Cada unidad de reacción cuesta ${r.unidad.costo.toFixed(1).replace('.', ',')} M y se cobra a ${r.unidad.precio} M: pierde plata.</div>
            : <small className="cm-nota">Cada unidad de reacción cuesta ${r.unidad.costo.toFixed(1).replace('.', ',')} M y se cobra a ${r.unidad.precio} M (margen {Math.round(r.unidad.margenPct * 100)} %).</small>}
          <h3>Supuestos por ciudad</h3>
          <table><thead><tr><th>Ciudad</th><th>Margen del guarda hoy</th><th>Supervisores hoy (estimado)</th></tr></thead>
            <tbody>{zonasOrdenadas.map(z => <tr key={z.zona}><td>{z.zona}</td><td><Numero valor={Math.round((s.zonas[z.zona]?.margen ?? 0) * 1000) / 10} paso={0.1} sufijo="%" onChange={n => zona(z.zona, { margen: n / 100 })} /></td><td><Numero valor={s.zonas[z.zona]?.supervisoresHoy ?? 0} paso={0.1} onChange={n => zona(z.zona, { supervisoresHoy: n })} /></td></tr>)}</tbody></table>
        </section>
        <DescripcionEscenario nombre={nombreEscenario} corte={datos.corte} s={s} r={r} opcion={opcion} precioAnalitica={precioOpcion(opcion)} />
      </section>
    </div>
  </div>;
}

const lista = (xs: string[]) => (xs.length ? xs.join(', ') : 'ninguna');
const num = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/0+$/, '').replace('.', ','));

/** «Qué compone este escenario»: se arma con los valores del escenario, así siempre coincide con los números. */
function DescripcionEscenario({ nombre, corte, s, r, opcion, precioAnalitica }: { nombre: string; corte: string | null; s: SupuestosModelo; r: ReturnType<typeof calcularModelo>; opcion: string; precioAnalitica: number }) {
  const porModo = (m: ModoZona) => r.zonas.filter(z => z.modo === m).map(z => `${z.zona} (${z.tiendas})`);
  const central = { ...VACIO.central!, ...(s.central || {}) };
  const p = s.proporciones;
  return <section className="cm-hoja cm-interna cm-descripcion">
    <h2>Qué compone este escenario <span className="cm-insignia">INTERNO</span><small>{nombre ? `«${nombre}»` : 'Escenario sin guardar'} · datos de tiendas al {corte}</small></h2>
    {s.nota && <p className="cm-nota-escenario">{s.nota}</p>}
    <dl>
      <dt>Nuevo Modelo</dt><dd>{lista(porModo('modelo'))}. Guarda solo en tiendas A; unidades de reacción y analítica en todas.</dd>
      <dt>Guarda y analítica</dt><dd>{lista(porModo('guarda_analitica'))}.</dd>
      <dt>Modelo Actual</dt><dd>{lista(porModo('fuera'))}.</dd>
      <dt>Precios al cliente</dt><dd>Unidad de reacción (una persona en moto, turno de 12 h): ${num(s.precioUnidad)} M al mes. Analítica, opción {opcion}: ${num(precioAnalitica)} M por tienda al mes{opcion === 'E' ? `, más el ${Math.round(s.opcionE.parteMerma * 100)} % de la merma evitada` : ''}.</dd>
      <dt>Cobertura (tiendas por unidad, día / noche)</dt><dd>Nivel A (con guarda): {num(p.A.dia)} / {num(p.A.noche)} · Nivel B: {num(p.B.dia)} / {num(p.B.noche)} · Nivel C: {num(p.C.dia)} / {num(p.C.noche)}. Resultado: {r.total.unidades} unidades ({r.total.unidadesDia} de día, {r.total.unidadesNoche} de noche).</dd>
      <dt>Costos nuestros</dt><dd>{num(s.personasPorTurno)} personas por turno de 12 h a ${num(s.costoPersona)} M por persona; analítica a ${num(s.costoAnalitica)} M por tienda; guarda nuevo en tienda A sin guarda: ${num(s.valorGuardaNuevo)} M.</dd>
      <dt>Central de monitoreo</dt><dd>{central.puestosHoy || central.puestosModelo ? `${num(central.puestosHoy)} puestos de 24 h hoy → ${num(central.puestosModelo)} con el modelo, ${num(central.personasPorPuesto)} personas por puesto, $${num(central.costoPersona)} M por operador (ahorro de $${Math.round(r.total.ahorroCentral)} M al mes).` : 'No incluida.'}</dd>
      <dt>Merma</dt><dd>Escenario de reducción del {Math.round(s.reduccionMerma * 100)} % sobre la merma desconocida de las tiendas incluidas (no es compromiso).</dd>
    </dl>
  </section>;
}
