import { useEffect, useState } from 'react';

// La SIIO instalable (Juan, 2026-12-03). Lo mismo que SecurityOps (src/components/InstallPWA.jsx), con sus fallas corregidas:
// - el aviso `beforeinstallprompt` se captura al arrancar la aplicación, no solo con la pantalla de ingreso abierta: así
//   quien ya tiene la sesión puede instalar desde su menú de perfil;
// - el iPad con iPadOS se presenta como Mac: se reconoce por la pantalla táctil;
// - al instalarse (`appinstalled`) el botón desaparece sin recargar.

export type ModoInstalacion = 'instalada' | 'boton' | 'apple' | 'no_disponible';
type AvisoInstalacion = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> };

/** Lógica pura: en qué equipo está y qué se le puede ofrecer. */
export function plataformaDe({ userAgent, maxTouchPoints = 0, standalone = false }: { userAgent: string; maxTouchPoints?: number; standalone?: boolean }) {
  const ua = userAgent.toLowerCase();
  const apple = /iphone|ipad|ipod/.test(ua) || (/macintosh/.test(ua) && maxTouchPoints > 1);
  return { apple, instalada: standalone };
}

export function modoDe({ apple, instalada, hayAviso }: { apple: boolean; instalada: boolean; hayAviso: boolean }): ModoInstalacion {
  if (instalada) return 'instalada';
  if (hayAviso) return 'boton';
  if (apple) return 'apple';
  return 'no_disponible';
}

let aviso: AvisoInstalacion | null = null;
let instaladaAhora = false;
const oyentes = new Set<() => void>();
const avisar = () => oyentes.forEach(oyente => oyente());

/** Se llama una vez al arrancar (main.tsx), antes de que exista cualquier pantalla. */
export function escucharInstalacion() {
  if (typeof window === 'undefined') return;
  window.addEventListener('beforeinstallprompt', evento => {
    evento.preventDefault();
    aviso = evento as AvisoInstalacion;
    avisar();
  });
  window.addEventListener('appinstalled', () => { aviso = null; instaladaAhora = true; avisar(); });
}

const enModoApp = () => typeof window !== 'undefined' && (window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true);

export function useInstalacion() {
  const [, setVersion] = useState(0);
  const [instalando, setInstalando] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    const oyente = () => setVersion(v => v + 1);
    oyentes.add(oyente);
    return () => { oyentes.delete(oyente); };
  }, []);
  const { apple } = plataformaDe({ userAgent: navigator.userAgent, maxTouchPoints: navigator.maxTouchPoints });
  const modo = modoDe({ apple, instalada: instaladaAhora || enModoApp(), hayAviso: Boolean(aviso) });
  const instalar = async () => {
    if (!aviso) return;
    setInstalando(true); setError('');
    try {
      await aviso.prompt();
      const { outcome } = await aviso.userChoice;
      // Chrome entrega el aviso una sola vez: aceptado o no, se gasta.
      aviso = null;
      if (outcome !== 'accepted') setError('Instalación cancelada. Puede instalarla después desde el menú del navegador.');
      avisar();
    } catch {
      setError('No se pudo instalar. Intente desde el menú del navegador: «Instalar aplicación».');
    } finally {
      setInstalando(false);
    }
  };
  return { modo, instalar, instalando, error };
}
