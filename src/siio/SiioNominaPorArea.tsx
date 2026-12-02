import { useEffect, useState } from 'react';
import { conGuardado } from './SiioTorreAvancys';

// Nómina por área, en vivo desde Avancys (Juan, 2026-12-01: «si Avancys tiene la información, léala allá»). Reemplaza
// el Excel de nómina cargado a mano, que se quedó en junio. Cálculo en avancys-nomina-area.js.

export type NominaPorArea = {
  mes: string;
  areas: { area: string; personas: number; costo: number; costo_por_persona: number; devengado?: number; deducciones?: number; neto?: number }[];
  total: { personas: number; costo: number; devengado?: number; deducciones?: number; neto?: number };
  liquidado?: boolean;
  motivo_liquidado?: string;
  sin_empleado: { costo: number; terceros: number };
  ligado: number | null;
  medido_en?: string;
  desde_guardado?: boolean;
  legible?: boolean;
  autenticado?: boolean;
  motivo?: string;
};

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const nombreMes = (mes: string) => `${MESES[Number(mes.slice(5, 7)) - 1] || mes} de ${mes.slice(0, 4)}`;
const millones = (valor: number) => `$${(valor / 1e6).toLocaleString('es-CO', { maximumFractionDigits: 0 })} M`;
const millonesConDecimal = (valor: number) => `$${(valor / 1e6).toLocaleString('es-CO', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} M`;

export function SiioNominaPorArea({ mes }: { mes: string | null }) {
  const [datos, setDatos] = useState<NominaPorArea | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    if (!mes) return;
    setDatos(null);
    setError(false);
    void conGuardado<NominaPorArea>(`/api/siio/avancys/nomina-por-area?mes=${encodeURIComponent(mes)}`, { aplicar: setDatos, fallar: () => setError(true) });
  }, [mes]);

  const conLiquidado = Boolean(datos?.liquidado);
  return <details className="siio-plegado">
    <summary>Nómina por área · {mes ? nombreMes(mes) : 'último mes cerrado'} · Avancys</summary>
    {!mes ? <p className="siio-nota">Esperando el último mes cerrado de Avancys.</p>
      : error ? <p className="siio-alert-text">No se pudo leer la nómina por área de Avancys.</p>
        : !datos ? <p className="siio-nota">Leyendo Avancys…</p>
          : datos.legible === false || datos.autenticado === false || !datos.areas ? <p className="siio-alert-text">Avancys no respondió: {datos.motivo || 'sin detalle'}.</p>
            : <>
              <p className="siio-nota">{nombreMes(datos.mes)[0].toUpperCase() + nombreMes(datos.mes).slice(1)}, por el departamento de cada empleado en Avancys. Devengado, deducciones y neto: las nóminas liquidadas del mes. Costo del mes: lo que registra la contabilidad (incluye provisiones y aportes).{datos.liquidado === false ? ` Sin devengado, deducciones ni neto: ${datos.motivo_liquidado === 'sin_permiso' ? 'Avancys no deja leer la nómina liquidada' : 'no se pudo leer la nómina liquidada'}.` : ''}</p>
              <div className="siio-tabla-wrap"><table className="siio-tabla apilable">
                <thead><tr><th>Área</th><th className="num">Personas</th>{conLiquidado ? <><th className="num">Devengado</th><th className="num">Deducciones</th><th className="num">Neto pagado</th></> : <th className="num">Costo por persona</th>}<th className="num total">Costo del mes</th></tr></thead>
                <tbody>{datos.areas.map(fila => <tr key={fila.area}>
                  <td><span className="nombre">{fila.area}</span></td>
                  <td className="num" data-etiqueta="Personas"><strong>{fila.personas.toLocaleString('es-CO')}</strong></td>
                  {conLiquidado ? <>
                    <td className="num" data-etiqueta="Devengado"><strong>{millones(fila.devengado || 0)}</strong></td>
                    <td className="num" data-etiqueta="Deducciones"><strong>{millones(fila.deducciones || 0)}</strong></td>
                    <td className="num" data-etiqueta="Neto pagado"><strong>{millones(fila.neto || 0)}</strong></td>
                  </> : <td className="num" data-etiqueta="Costo por persona"><strong>{millonesConDecimal(fila.costo_por_persona)}</strong></td>}
                  <td className="num total"><strong>{millones(fila.costo)}</strong></td>
                </tr>)}
                {datos.sin_empleado.costo ? <tr>
                  <td><span className="nombre">Aportes a pensiones, ARL y cajas, y otros terceros</span><span className="siio-chip marca">sin repartir</span></td>
                  <td className="num" data-etiqueta="Personas">—</td>
                  {conLiquidado ? <><td className="num" data-etiqueta="Devengado">—</td><td className="num" data-etiqueta="Deducciones">—</td><td className="num" data-etiqueta="Neto pagado">—</td></> : <td className="num" data-etiqueta="Costo por persona">—</td>}
                  <td className="num total"><strong>{millones(datos.sin_empleado.costo)}</strong></td>
                </tr> : null}</tbody>
                <tfoot><tr><th>Total</th><th className="num" data-etiqueta="Personas">{datos.total.personas.toLocaleString('es-CO')}</th>{conLiquidado ? <><th className="num" data-etiqueta="Devengado">{millones(datos.total.devengado || 0)}</th><th className="num" data-etiqueta="Deducciones">{millones(datos.total.deducciones || 0)}</th><th className="num" data-etiqueta="Neto pagado">{millones(datos.total.neto || 0)}</th></> : <th className="num" data-etiqueta="Costo por persona">—</th>}<th className="num total">{millones(datos.total.costo)}</th></tr></tfoot>
              </table></div>
              <p className="siio-nota" style={{ marginTop: 6 }}>El costo total es el mismo «personal» del estado de resultados; {datos.sin_empleado.terceros} terceros no son empleados y no se reparten por área.{conLiquidado ? ' El neto pagado incluye las liquidaciones de contrato y los anticipos de quincena del mes; la segunda quincena trae el devengado del mes completo.' : ''}</p>
            </>}
  </details>;
}
