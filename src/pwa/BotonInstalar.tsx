import { useState } from 'react';
import { Download, Share } from 'lucide-react';
import { useInstalacion } from './instalacion';
import './instalar.css';

// En la pantalla de ingreso (como SecurityOps): botón de contorno claro, NO amarillo, porque el amarillo de esa pantalla
// es «Ingresar» y dos rellenos amarillos ya no dirían por dónde se entra. En iPhone y iPad, la instrucción de Apple.
export function InstalarEnIngreso() {
  const { modo, instalar, instalando, error } = useInstalacion();
  if (modo === 'boton') {
    return <div className="sn-instalar">
      <button type="button" className="sn-instalar-boton" onClick={() => void instalar()} disabled={instalando}>
        <Download size={18} aria-hidden="true" />{instalando ? 'Instalando…' : 'Instalar la SIIO en este equipo'}
      </button>
      {error ? <p className="sn-instalar-error" role="status">{error}</p> : null}
    </div>;
  }
  if (modo === 'apple') {
    return <p className="sn-instalar sn-instalar-apple">Para instalarla: toque <Share size={15} aria-label="Compartir" /> y luego «Agregar a inicio».</p>;
  }
  return null;
}

// En el menú de perfil, para quien ya tiene la sesión abierta (en SecurityOps solo se ofrecía antes de entrar).
export function InstalarEnMenu({ onListo }: { onListo?: () => void }) {
  const { modo, instalar, instalando, error } = useInstalacion();
  const [verPasos, setVerPasos] = useState(false);
  if (modo === 'boton') {
    return <>
      <button type="button" role="menuitem" className="user-menu-item" disabled={instalando} onClick={async () => { await instalar(); onListo?.(); }}>
        <Download size={16} aria-hidden="true" />{instalando ? 'Instalando…' : 'Instalar la SIIO en este equipo'}
      </button>
      {error ? <small className="user-menu-error" role="status">{error}</small> : null}
    </>;
  }
  if (modo === 'apple') {
    return <>
      <button type="button" role="menuitem" className="user-menu-item" aria-expanded={verPasos} onClick={() => setVerPasos(v => !v)}>
        <Download size={16} aria-hidden="true" />Instalar la SIIO en este equipo
      </button>
      {verPasos ? <small className="sn-instalar-pasos">En Safari: toque <Share size={13} aria-label="Compartir" /> y luego «Agregar a inicio».</small> : null}
    </>;
  }
  return null;
}
