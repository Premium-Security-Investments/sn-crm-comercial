import { RefreshCw } from 'lucide-react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import './instalar.css';

// Versión nueva de la SIIO (como ReloadPrompt de SecurityOps): con registerType 'prompt' la versión nueva espera y NO
// recarga a nadie a media edición. Se revisa cada 15 min; la persona decide cuándo actualizar. Si no lo hace, entra sola
// la próxima vez que abra la SIIO con todas las ventanas cerradas.
export const REVISAR_CADA_MS = 15 * 60 * 1000;

export function AvisoActualizacion() {
  const { needRefresh: [hayVersion, setHayVersion], updateServiceWorker } = useRegisterSW({
    onRegisteredSW(_url, registro) {
      if (registro) window.setInterval(() => { registro.update().catch(() => undefined); }, REVISAR_CADA_MS);
    },
  });
  if (!hayVersion) return null;
  const aplicar = () => {
    void updateServiceWorker(true);
    // Red de seguridad: si el evento del service worker no llega, se recarga igual.
    window.setTimeout(() => window.location.reload(), 1800);
  };
  return <div className="sn-version-nueva" role="status">
    <span>Hay una versión nueva de la SIIO.</span>
    <button type="button" onClick={aplicar}><RefreshCw size={15} aria-hidden="true" />Actualizar</button>
    <button type="button" className="sn-version-luego" onClick={() => setHayVersion(false)}>Más tarde</button>
  </div>;
}
